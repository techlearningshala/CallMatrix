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

    rows = await pool.fetch(
        f"""
        SELECT
            l.client_number,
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
          AND {bl}
          AND ($3::text IS NULL OR l.client_number ILIKE '%' || $3 || '%')
          {team_filter}
        GROUP BY l.client_number
        ORDER BY {order_col} {order_dir}
        LIMIT $4 OFFSET $5
        """,
        dates.from_date, dates.to_date, search, limit, offset,
    )

    total = await pool.fetchval(
        f"""
        SELECT COUNT(DISTINCT client_number) FROM {t}
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          AND {bl}
          AND ($3::text IS NULL OR client_number ILIKE '%' || $3 || '%')
          {team_filter}
        """,
        dates.from_date, dates.to_date, search,
    )

    summary = await pool.fetchrow(
        f"""
        SELECT
            COUNT(DISTINCT client_number)                           AS total_leads,
            ROUND(AVG(talk_time))                                   AS avg_talk_time,
            ROUND(AVG(call_count), 1)                               AS avg_calls_per_lead,
            COUNT(*) FILTER (WHERE rep_count > 1)                   AS multi_rep_leads
        FROM (
            SELECT
                client_number,
                SUM(talk_time)               AS talk_time,
                COUNT(*)                     AS call_count,
                COUNT(DISTINCT agent_number) AS rep_count
            FROM {t}
            WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
              AND {bl}
              AND ($3::text IS NULL OR client_number ILIKE '%' || $3 || '%')
              {team_filter}
            GROUP BY client_number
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
