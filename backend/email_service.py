import os
import aiosmtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import logging

log = logging.getLogger(__name__)

SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "CallMatrix Reports")

async def send_email(to_email: str, subject: str, html_body: str, to_name: str = ""):
    if not SMTP_USER or not SMTP_PASSWORD:
        log.error("SMTP credentials not configured")
        return False
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{SMTP_FROM_NAME} <{SMTP_USER}>"
        msg["To"] = f"{to_name} <{to_email}>" if to_name else to_email
        msg.attach(MIMEText(html_body, "html"))
        await aiosmtplib.send(
            msg,
            hostname=SMTP_HOST,
            port=SMTP_PORT,
            username=SMTP_USER,
            password=SMTP_PASSWORD,
            start_tls=True,
        )
        log.info(f"Email sent to {to_email}")
        return True
    except Exception as e:
        log.error(f"Failed to send email to {to_email}: {e}")
        return False


def build_report_html(
    recipient_name: str,
    recipient_role: str,
    report_date: str,
    teams_data: list,
    kpi_columns: list,
) -> str:
    """Build HTML email for performance report."""

    KPI_LABELS = {
        "calls": "Total Calls",
        "outgoing": "Outgoing",
        "incoming": "Incoming",
        "connected": "Connected",
        "connect_rate": "Connect %",
        "talk_time": "Talk Time",
        "avg_duration": "Avg Duration",
        "productive": "Productive",
        "unique_leads": "Leads",
        "points": "Points",
        "fake_dials": "Fake Dials",
    }

    TARGET_MAP = {
        "calls": 250,
        "connect_rate": 60,
        "talk_time": 7200,  # seconds
        "points": 320,
        "productive": 75,
    }

    def fmt_val(key, val):
        if key == "talk_time":
            m = int(val) // 60
            return f"{m}m"
        if key == "connect_rate":
            return f"{val}%"
        if key == "points":
            return str(round(val))
        return str(val)

    def pct_color(pct):
        if pct >= 90: return "#10B981"
        if pct >= 70: return "#F59E0B"
        return "#EF4444"

    def pct_bg(pct):
        if pct >= 90: return "#F0FDF4"
        if pct >= 70: return "#FFFBEB"
        return "#FEF2F2"

    def pct_emoji(pct):
        if pct >= 90: return "🟢"
        if pct >= 70: return "🟡"
        return "🔴"

    def get_agent_pct(agent, key):
        target = TARGET_MAP.get(key)
        if not target: return None
        val = agent.get(key, 0) or 0
        if key == "talk_time": val = val / 60  # convert to minutes
        if key == "talk_time": target = target / 60
        return min(round(val / target * 100), 100)

    # Build teams HTML
    teams_html = ""
    for team in teams_data:
        tl_name = team["team_leader"]
        agents = team["agents"]
        achieved = [a for a in agents if (get_agent_pct(a, "points") or 0) >= 90]
        partial = [a for a in agents if 70 <= (get_agent_pct(a, "points") or 0) < 90]
        below = [a for a in agents if (get_agent_pct(a, "points") or 0) < 70]

        # Table headers
        col_headers = "".join([
            f'<th style="padding:8px 12px;text-align:right;color:#64748B;font-size:11px;font-weight:600;text-transform:uppercase;border-bottom:2px solid #E2E8F0;">{KPI_LABELS.get(c, c)}</th>'
            for c in kpi_columns
        ])

        def agent_rows(agent_list, category_label, bg_color):
            rows = ""
            for a in agent_list:
                pts = a.get("calls", 0) + round((a.get("talk_time", 0) or 0) / 60) - (a.get("fake_dials", 0) or 0)
                pts_pct = min(pts / 320 * 100, 100)
                row_cells = ""
                for c in kpi_columns:
                    if c == "points":
                        val = pts
                        pct = pts_pct
                    else:
                        val = a.get(c, 0) or 0
                        pct = get_agent_pct(a, c)
                    cell_color = pct_color(pct) if pct is not None else "#0F172A"
                    row_cells += f'<td style="padding:8px 12px;text-align:right;color:{cell_color};font-weight:600;">{fmt_val(c, val)}</td>'
                emoji = pct_emoji(pts_pct)
                rows += f"""
                <tr style="background:{bg_color};border-bottom:1px solid #F1F5F9;">
                    <td style="padding:8px 12px;font-weight:600;color:#0F172A;">{emoji} {a['agent_name']}</td>
                    {row_cells}
                    <td style="padding:8px 12px;text-align:right;">
                        <div style="background:#E2E8F0;border-radius:4px;height:6px;width:80px;display:inline-block;vertical-align:middle;">
                            <div style="background:{pct_color(pts_pct)};height:100%;width:{pts_pct}%;border-radius:4px;"></div>
                        </div>
                        <span style="font-size:11px;color:{pct_color(pts_pct)};margin-left:4px;">{round(pts_pct)}%</span>
                    </td>
                </tr>"""
            return rows

        achieved_rows = agent_rows(achieved, "Achieved", "#F0FDF4")
        partial_rows = agent_rows(partial, "Partial", "#FFFBEB")
        below_rows = agent_rows(below, "Below", "#FEF2F2")

        # Team summary
        total_calls = sum(a.get("calls", 0) or 0 for a in agents)
        total_conn = sum(a.get("connected", 0) or 0 for a in agents)
        total_talk = sum((a.get("talk_time", 0) or 0) for a in agents)
        avg_cr = round(total_conn / total_calls * 100, 1) if total_calls else 0
        total_pts = sum(
            max(a.get("calls", 0) + round((a.get("talk_time", 0) or 0) / 60) - (a.get("fake_dials", 0) or 0), 0)
            for a in agents
        )

        teams_html += f"""
        <div style="margin-bottom:32px;">
            <div style="background:#1E293B;padding:12px 20px;border-radius:8px 8px 0 0;display:flex;justify-content:space-between;align-items:center;">
                <div>
                    <h3 style="color:white;margin:0;font-size:15px;">👥 {tl_name}'s Team</h3>
                    <p style="color:#94A3B8;margin:2px 0 0;font-size:12px;">{len(agents)} counsellors</p>
                </div>
                <div style="display:flex;gap:20px;text-align:center;">
                    <div><div style="color:#10B981;font-size:16px;font-weight:800;">{len(achieved)}</div><div style="color:#94A3B8;font-size:10px;">✅ Achieved</div></div>
                    <div><div style="color:#F59E0B;font-size:16px;font-weight:800;">{len(partial)}</div><div style="color:#94A3B8;font-size:10px;">🟡 Partial</div></div>
                    <div><div style="color:#EF4444;font-size:16px;font-weight:800;">{len(below)}</div><div style="color:#94A3B8;font-size:10px;">🔴 Below</div></div>
                </div>
            </div>
            <table style="width:100%;border-collapse:collapse;background:white;">
                <thead>
                    <tr style="background:#F8FAFC;">
                        <th style="padding:8px 12px;text-align:left;color:#64748B;font-size:11px;font-weight:600;text-transform:uppercase;border-bottom:2px solid #E2E8F0;">Counsellor</th>
                        {col_headers}
                        <th style="padding:8px 12px;text-align:right;color:#64748B;font-size:11px;font-weight:600;text-transform:uppercase;border-bottom:2px solid #E2E8F0;">Progress</th>
                    </tr>
                </thead>
                <tbody>
                    {achieved_rows}
                    {partial_rows}
                    {below_rows}
                </tbody>
                <tfoot>
                    <tr style="background:#F8FAFC;font-weight:700;border-top:2px solid #E2E8F0;">
                        <td style="padding:8px 12px;color:#0F172A;">Team Total</td>
                        {"".join([f'<td style="padding:8px 12px;text-align:right;color:#0F172A;">{fmt_val(c, sum(a.get(c,0) or 0 for a in agents)) if c not in ["connect_rate","points","avg_duration"] else (f"{avg_cr}%" if c=="connect_rate" else str(total_pts) if c=="points" else "—")}</td>' for c in kpi_columns])}
                        <td style="padding:8px 12px;"></td>
                    </tr>
                </tfoot>
            </table>
            <div style="background:#F8FAFC;padding:10px 20px;border-radius:0 0 8px 8px;display:flex;gap:24px;border-top:1px solid #E2E8F0;">
                <span style="font-size:12px;color:#64748B;">📞 {total_calls:,} calls</span>
                <span style="font-size:12px;color:#64748B;">✅ {avg_cr}% connect rate</span>
                <span style="font-size:12px;color:#64748B;">⏱ {total_talk//3600}h {(total_talk%3600)//60}m talk time</span>
                <span style="font-size:12px;color:#64748B;">🎯 {total_pts:,} total points</span>
            </div>
        </div>"""

    return f"""
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Inter,Arial,sans-serif;">
    <div style="max-width:800px;margin:0 auto;padding:20px;">

        <!-- Header -->
        <div style="background:linear-gradient(135deg,#1E293B,#0F172A);padding:24px 28px;border-radius:12px 12px 0 0;text-align:center;">
            <h1 style="color:white;margin:0;font-size:22px;font-weight:800;">📊 Performance Report</h1>
            <p style="color:#94A3B8;margin:6px 0 0;font-size:13px;">{report_date}</p>
        </div>

        <!-- Greeting -->
        <div style="background:white;padding:20px 28px;border-left:4px solid #FF1493;">
            <p style="margin:0;font-size:14px;color:#0F172A;">Hi <strong>{recipient_name}</strong> ({recipient_role}),</p>
            <p style="margin:8px 0 0;font-size:13px;color:#64748B;">Here is your team's performance report for <strong>{report_date}</strong>.</p>
        </div>

        <!-- Legend -->
        <div style="background:white;padding:12px 28px;border-top:1px solid #F1F5F9;display:flex;gap:20px;">
            <span style="font-size:12px;">🟢 Achieved ≥90% of target</span>
            <span style="font-size:12px;">🟡 Partial 70-89% of target</span>
            <span style="font-size:12px;">🔴 Below &lt;70% of target</span>
        </div>

        <!-- Teams -->
        <div style="margin-top:16px;">
            {teams_html}
        </div>

        <!-- Footer -->
        <div style="background:#1E293B;padding:16px 28px;border-radius:0 0 12px 12px;text-align:center;margin-top:8px;">
            <p style="color:#475569;margin:0;font-size:11px;">This is an automated report from SalesIntelligence · LearningShala</p>
            <p style="color:#475569;margin:4px 0 0;font-size:11px;">© 2026 LearningShala. All rights reserved.</p>
        </div>
    </div>
</body>
</html>"""
