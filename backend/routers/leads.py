import permissions
from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, Query

import auth
from deps import DateRange, get_pool

router = APIRouter()

_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"


def _source_table(source: str) -> str:
    if source == "smartflo":
        return "calls"
    if source == "callyzer":
        return "callyzer_calls"
    return "unified_calls"


def _blacklist(source: str) -> str:
    if source == "callyzer":
        return "1=1"
    return _NO_BLACKLIST


@router.get("")
async def lead_engagement(
    dates: DateRange = Depends(),
    search: Optional[str] = Query(default=None),
    sort_by: str = Query(default="calls"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, le=200),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    team_leader: Optional[str] = Query(default=None),
    min_calls: Optional[int] = Query(default=None),
    max_calls: Optional[int] = Query(default=None),
    first_contact_after: Optional[str] = Query(default=None),
    first_contact_before: Optional[str] = Query(default=None),
    last_contact_after: Optional[str] = Query(default=None),
    last_contact_before: Optional[str] = Query(default=None),
    crm_created_after: Optional[str] = Query(default=None),
    crm_created_before: Optional[str] = Query(default=None),
    connected_filter: Optional[str] = Query(default=None),
    crm_match: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    valid_sorts = {"calls", "talk_time", "connected", "last_contact", "reps"}
    order_col = sort_by if sort_by in valid_sorts else "calls"
    order_dir = "ASC" if order_col == "last_contact" else "DESC"
    offset = (page - 1) * limit
    t = _source_table(source)
    bl = _blacklist(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)

    # Build advanced filters (HAVING clause - applied after GROUP BY)
    having_parts = []
    if min_calls: having_parts.append(f"COUNT(*) >= {int(min_calls)}")
    if max_calls: having_parts.append(f"COUNT(*) <= {int(max_calls)}")
    if first_contact_after: having_parts.append(f"MIN((start_time AT TIME ZONE 'Asia/Kolkata')::date) >= '{first_contact_after}'")
    if first_contact_before: having_parts.append(f"MIN((start_time AT TIME ZONE 'Asia/Kolkata')::date) <= '{first_contact_before}'")
    if last_contact_after: having_parts.append(f"MAX((start_time AT TIME ZONE 'Asia/Kolkata')::date) >= '{last_contact_after}'")
    if last_contact_before: having_parts.append(f"MAX((start_time AT TIME ZONE 'Asia/Kolkata')::date) <= '{last_contact_before}'")
    if connected_filter == "connected": having_parts.append("COUNT(*) FILTER (WHERE status = 'connected') > 0")
    if connected_filter == "never_connected": having_parts.append("COUNT(*) FILTER (WHERE status = 'connected') = 0")
    having_clause = "HAVING " + " AND ".join(having_parts) if having_parts else ""

    # CRM match filter
    crm_filter = ""
    if crm_match == "matched": crm_filter = "AND c.phone_plain IS NOT NULL"
    elif crm_match == "unmatched": crm_filter = "AND c.phone_plain IS NULL"

    # CRM date filter
    crm_date_filter = ""
    if crm_created_after or crm_created_before:
        if crm_created_after: crm_date_filter += f" AND c.created_at_crm >= '{crm_created_after}'"
        if crm_created_before: crm_date_filter += f" AND c.created_at_crm <= '{crm_created_before}'"
        # Force matched when filtering by CRM date
        if not crm_filter: crm_filter = "AND c.phone_plain IS NOT NULL"

    rows = await pool.fetch(
        f"""
        SELECT
            REPLACE(l.client_number, '+', '') AS client_number,
            COUNT(*)                                            AS calls,
            COUNT(*) FILTER (WHERE status = 'connected')       AS connected,
            COALESCE(SUM(talk_time), 0)                        AS talk_time,
            ROUND(AVG(call_duration))                          AS avg_duration,
            COUNT(DISTINCT agent_number)                       AS reps,
            MIN((start_time AT TIME ZONE 'Asia/Kolkata')::date) AS first_contact,
            MAX((start_time AT TIME ZONE 'Asia/Kolkata')::date) AS last_contact,
            MAX(c.name)                                         AS crm_name,
            MAX(c.email)                                        AS crm_email,
            MAX(c.owner_name)                                   AS crm_owner,
            MAX(c.created_at_crm)                               AS crm_created_at
        FROM {t} l
        LEFT JOIN crm_contacts c ON c.phone_plain = REPLACE(l.client_number, '+', '')
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
          AND {bl}
          AND ($3::text IS NULL OR REPLACE(l.client_number, '+', '') ILIKE '%' || $3 || '%')
          {team_filter}
          {crm_filter}
          {crm_date_filter}
        GROUP BY REPLACE(l.client_number, '+', '')
        {having_clause}
        ORDER BY {order_col} {order_dir}
        LIMIT $4 OFFSET $5
        """,
        dates.from_date, dates.to_date, search, limit, offset,
    )

    total = await pool.fetchval(
        f"""
        SELECT COUNT(*) FROM (
            SELECT REPLACE(l.client_number, '+', '')
            FROM {t} l
            LEFT JOIN crm_contacts c ON c.phone_plain = REPLACE(l.client_number, '+', '')
            WHERE (l.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
              AND {bl}
              AND ($3::text IS NULL OR REPLACE(l.client_number, '+', '') ILIKE '%' || $3 || '%')
              {team_filter}
              {crm_filter}
              {crm_date_filter}
            GROUP BY REPLACE(l.client_number, '+', '')
            {having_clause}
        ) sub
        """,
        dates.from_date, dates.to_date, search,
    )

    summary = await pool.fetchrow(
        f"""
        SELECT
            COUNT(DISTINCT sub.client_number)                       AS total_leads,
            ROUND(AVG(talk_time))                                   AS avg_talk_time,
            ROUND(AVG(call_count), 1)                               AS avg_calls_per_lead,
            COUNT(*) FILTER (WHERE rep_count > 1)                   AS multi_rep_leads
        FROM (
            SELECT
                REPLACE(l.client_number, '+', '') AS client_number,
                SUM(l.talk_time)               AS talk_time,
                COUNT(*)                     AS call_count,
                COUNT(DISTINCT l.agent_number) AS rep_count
            FROM {t} l
            LEFT JOIN crm_contacts c ON c.phone_plain = REPLACE(l.client_number, '+', '')
            WHERE (l.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
              AND {bl}
              AND ($3::text IS NULL OR REPLACE(l.client_number, '+', '') ILIKE '%' || $3 || '%')
              {team_filter}
              {crm_filter}
              {crm_date_filter}
            GROUP BY REPLACE(l.client_number, '+', '')
            {having_clause}
        ) sub
        """,
        dates.from_date, dates.to_date, search,
    )

    return {
        "summary": dict(summary),
        "total": total,
        "page": page,
        "limit": limit,
        "results": [dict(r) for r in rows],
    }


@router.get("/engagement-stats")
async def lead_engagement_stats(
    dates: DateRange = Depends(),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    crm_match: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Distribution of leads by attempt count and connected count."""
    t = _source_table(source)
    bl = _blacklist(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)

    crm_join = "LEFT JOIN crm_contacts c ON c.phone_plain = REPLACE(l.client_number, '+', '')"
    crm_filter = ""
    if crm_match == "matched": crm_filter = "AND c.phone_plain IS NOT NULL"
    elif crm_match == "unmatched": crm_filter = "AND c.phone_plain IS NULL"

    rows = await pool.fetch(f"""
        WITH lead_stats AS (
            SELECT
                REPLACE(l.client_number, '+', '') AS client_number,
                COUNT(*) AS attempts,
                COUNT(*) FILTER (WHERE l.status = 'connected') AS connected
            FROM {t} l
            {crm_join}
            WHERE (l.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
              AND {bl}
              {team_filter}
              {crm_filter}
            GROUP BY REPLACE(l.client_number, '+', '')
        ),
        bucketed AS (
            SELECT
                CASE WHEN attempts >= 20 THEN 20 ELSE attempts END AS attempt_bucket,
                COUNT(*) AS total_leads,
                COUNT(*) FILTER (WHERE connected > 0) AS connected_leads,
                COUNT(*) FILTER (WHERE connected = 0) AS never_connected
            FROM lead_stats
            GROUP BY CASE WHEN attempts >= 20 THEN 20 ELSE attempts END
        )
        SELECT * FROM bucketed ORDER BY attempt_bucket
    """, dates.from_date, dates.to_date)

    # Fill missing buckets 0-20
    data_map = {r['attempt_bucket']: dict(r) for r in rows}
    distribution = []
    for i in range(21):
        label = f"{i}+" if i == 20 else str(i)
        d = data_map.get(i, {})
        distribution.append({
            "attempts": i,
            "label": label,
            "total_leads": d.get("total_leads", 0),
            "connected_leads": d.get("connected_leads", 0),
            "never_connected": d.get("never_connected", 0),
        })

    # Summary stats
    all_leads = await pool.fetch(f"""
        WITH lead_stats AS (
            SELECT
                REPLACE(l.client_number, '+', '') AS client_number,
                COUNT(*) AS attempts,
                COUNT(*) FILTER (WHERE l.status = 'connected') AS connected
            FROM {t} l
            {crm_join}
            WHERE (l.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
              AND {bl}
              {team_filter}
              {crm_filter}
            GROUP BY REPLACE(l.client_number, '+', '')
        )
        SELECT
            COUNT(*) AS total_unique,
            COUNT(*) FILTER (WHERE connected > 0) AS ever_connected,
            ROUND(AVG(attempts), 1) AS avg_attempts
        FROM lead_stats
    """, dates.from_date, dates.to_date)

    summary = dict(all_leads[0]) if all_leads else {{}}
    never_contacted = data_map.get(0, {}).get("total_leads", 0)

    return {
        "summary": {
            "total_unique": summary.get("total_unique", 0),
            "ever_connected": summary.get("ever_connected", 0),
            "never_contacted": never_contacted,
            "avg_attempts": float(summary.get("avg_attempts") or 0),
        },
        "distribution": distribution,
    }
