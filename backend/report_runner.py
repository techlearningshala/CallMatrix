import asyncpg
import logging
import os
import json
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from email_service import send_email, build_report_html

log = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")

async def get_employee_data(pool, from_date, to_date, agent_names=None):
    """Fetch scorecard data for given agents."""
    name_filter = ""
    if agent_names:
        safe = ",".join(f"'{n.replace(chr(39), chr(39)*2)}'" for n in agent_names)
        name_filter = f"AND agent_name IN ({safe})"

    rows = await pool.fetch(f"""
        SELECT
            agent_name,
            COUNT(*) AS calls,
            COUNT(*) FILTER (WHERE direction='outbound') AS outgoing,
            COUNT(*) FILTER (WHERE direction='inbound') AS incoming,
            COUNT(*) FILTER (WHERE status='connected') AS connected,
            ROUND(COUNT(*) FILTER (WHERE status='connected') * 100.0 / NULLIF(COUNT(*),0),1) AS connect_rate,
            COALESCE(SUM(talk_time),0) AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status='connected')) AS avg_duration,
            COUNT(DISTINCT client_number) AS unique_leads,
            COUNT(*) FILTER (WHERE call_type='ClickToCall' AND status='missed'
                AND raw::jsonb->>'description'='Call missed') AS fake_dials
        FROM unified_calls
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
        AND agent_name IS NOT NULL
        {name_filter}
        GROUP BY agent_name
        ORDER BY calls DESC
    """, from_date, to_date)
    return [dict(r) for r in rows]


async def get_hierarchy(pool, user_id):
    """Get all agents in a user's hierarchy."""
    rows = await pool.fetch("""
        WITH RECURSIVE hierarchy AS (
            SELECT id, name FROM users WHERE reporting_to = $1 AND is_active = true
            UNION ALL
            SELECT u.id, u.name FROM users u
            JOIN hierarchy h ON u.reporting_to = h.id
            WHERE u.is_active = true
        )
        SELECT id, name FROM hierarchy
    """, user_id)
    return [dict(r) for r in rows]


async def run_report(report_id: int, pool: asyncpg.Pool):
    """Run a scheduled report and send emails."""
    report = await pool.fetchrow("SELECT * FROM scheduled_reports WHERE id=$1", report_id)
    if not report:
        raise Exception(f"Report {report_id} not found")

    report = dict(report)
    kpi_columns = report["kpi_columns"] if isinstance(report["kpi_columns"], list) else json.loads(report["kpi_columns"])
    recipient_roles = report["recipient_roles"] if isinstance(report["recipient_roles"], list) else json.loads(report["recipient_roles"])
    recipient_user_ids = report["recipient_user_ids"] if isinstance(report["recipient_user_ids"], list) else json.loads(report["recipient_user_ids"])

    today = date.today()
    freq = report["frequency"]
    if freq == "weekly":
        from_date = today - timedelta(days=7)
    else:
        from_date = today
    to_date = today

    report_date = today.strftime("%B %d, %Y") if freq == "daily" else f"{from_date.strftime('%b %d')} – {to_date.strftime('%b %d, %Y')}"

    # Get recipients
    recipients = []
    if recipient_roles:
        rows = await pool.fetch("""
            SELECT u.id, u.name, u.email, r.name as role_name, r.level as role_level
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE r.name = ANY($1) AND u.is_active = true AND u.email IS NOT NULL AND u.email != ''
        """, recipient_roles)
        recipients.extend([dict(r) for r in rows])

    if recipient_user_ids:
        rows = await pool.fetch("""
            SELECT u.id, u.name, u.email, r.name as role_name, r.level as role_level
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.id = ANY($1) AND u.is_active = true AND u.email IS NOT NULL AND u.email != ''
        """, [int(i) for i in recipient_user_ids])
        recipients.extend([dict(r) for r in rows])

    # Deduplicate
    seen = set()
    unique_recipients = []
    for r in recipients:
        if r["id"] not in seen:
            seen.add(r["id"])
            unique_recipients.append(r)

    sent_count = 0
    for recipient in unique_recipients:
        try:
            # Get hierarchy for this recipient
            hierarchy = await get_hierarchy(pool, recipient["id"])
            agent_names = [h["name"] for h in hierarchy if h["name"]]

            if not agent_names:
                continue

            # Get employee data
            employees = await get_employee_data(pool, from_date, to_date, agent_names)
            if not employees:
                continue

            # Group by team leader
            tl_map = {}
            for e in employees:
                # Find team leader for this agent
                tl_row = await pool.fetchrow("""
                    SELECT tl.name as tl_name
                    FROM users u
                    LEFT JOIN users tl ON tl.id = u.reporting_to
                    WHERE u.name = $1 AND u.is_active = true
                    LIMIT 1
                """, e["agent_name"])
                tl = tl_row["tl_name"] if tl_row and tl_row["tl_name"] else "Direct Reports"
                if tl not in tl_map:
                    tl_map[tl] = []
                tl_map[tl].append(e)

            teams_data = [{"team_leader": tl, "agents": agents} for tl, agents in tl_map.items()]

            # Build and send email
            html = build_report_html(
                recipient_name=recipient["name"],
                recipient_role=recipient["role_name"],
                report_date=report_date,
                teams_data=teams_data,
                kpi_columns=kpi_columns,
            )

            subject = f"📊 {'Daily' if freq=='daily' else 'Weekly'} Performance Report — {report_date}"
            ok = await send_email(recipient["email"], subject, html, recipient["name"])
            if ok:
                sent_count += 1

        except Exception as e:
            log.error(f"Error sending to {recipient.get('email')}: {e}")

    # Log the send
    await pool.execute("""
        INSERT INTO report_logs (report_id, sent_at, recipients_count, status)
        VALUES ($1, NOW(), $2, 'sent')
    """, report_id, sent_count)

    return sent_count


async def check_and_run_due_reports(pool: asyncpg.Pool):
    """Check which reports are due and run them."""
    now = datetime.now(IST)
    current_time = now.strftime("%H:%M")
    current_day = now.strftime("%A").lower()

    reports = await pool.fetch("""
        SELECT * FROM scheduled_reports WHERE is_active = true
    """)

    for report in reports:
        report = dict(report)
        schedule_time = report["schedule_time"][:5]  # HH:MM
        freq = report["frequency"]

        if schedule_time != current_time:
            continue

        if freq == "weekly":
            schedule_day = (report.get("schedule_day") or "monday").lower()
            if current_day != schedule_day:
                continue

        # Check not already sent in last hour
        last_log = await pool.fetchrow("""
            SELECT sent_at FROM report_logs WHERE report_id=$1 
            ORDER BY sent_at DESC LIMIT 1
        """, report["id"])

        if last_log and (now - last_log["sent_at"].replace(tzinfo=IST)).total_seconds() < 3300:
            continue

        log.info(f"Running scheduled report: {report['name']}")
        try:
            await run_report(report["id"], pool)
        except Exception as e:
            log.error(f"Report run failed: {e}")
            await pool.execute("""
                INSERT INTO report_logs (report_id, sent_at, recipients_count, status, error)
                VALUES ($1, NOW(), 0, 'failed', $2)
            """, report["id"], str(e))


async def run_report_preview(report_id: int, pool: asyncpg.Pool) -> str:
    """Generate preview HTML without sending email."""
    report = await pool.fetchrow("SELECT * FROM scheduled_reports WHERE id=$1", report_id)
    if not report:
        raise Exception(f"Report {report_id} not found")

    report = dict(report)
    kpi_columns = report["kpi_columns"] if isinstance(report["kpi_columns"], list) else json.loads(report["kpi_columns"])

    today = date.today()
    freq = report["frequency"]
    if freq == "weekly":
        from_date = today - timedelta(days=7)
    else:
        from_date = today
    to_date = today
    report_date = today.strftime("%B %d, %Y") if freq == "daily" else f"{from_date.strftime('%b %d')} – {to_date.strftime('%b %d, %Y')}"

    # Get sample data - all agents for preview
    employees = await get_employee_data(pool, from_date, to_date)
    if not employees:
        return "<p style='padding:20px;'>No data available for preview.</p>"

    # Group by team leader
    tl_map = {}
    for e in employees[:20]:  # limit for preview
        tl_row = await pool.fetchrow("""
            SELECT tl.name as tl_name FROM users u
            LEFT JOIN users tl ON tl.id = u.reporting_to
            WHERE u.name = $1 LIMIT 1
        """, e["agent_name"])
        tl = tl_row["tl_name"] if tl_row and tl_row["tl_name"] else "Direct Reports"
        if tl not in tl_map:
            tl_map[tl] = []
        tl_map[tl].append(e)

    teams_data = [{"team_leader": tl, "agents": agents} for tl, agents in list(tl_map.items())[:3]]

    return build_report_html(
        recipient_name="Preview User",
        recipient_role="Manager",
        report_date=report_date,
        teams_data=teams_data,
        kpi_columns=kpi_columns,
    )
