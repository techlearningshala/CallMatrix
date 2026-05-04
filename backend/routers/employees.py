from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query

import auth
from deps import DateRange, get_pool

router = APIRouter()

_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"


@router.get("")
async def leaderboard(
    dates: DateRange = Depends(),
    search: Optional[str] = Query(default=None),
    campaign: Optional[str] = Query(default=None),
    sort_by: str = Query(default="calls"),
    productive_threshold: int = Query(default=60),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Full employee leaderboard with sortable columns."""
    valid_sorts = {"calls", "talk_time", "connect_rate", "productive", "unique_leads"}
    order = sort_by if sort_by in valid_sorts else "calls"

    rows = await pool.fetch(
        f"""
        SELECT
            agent_name,
            agent_number,
            COUNT(*)                                                        AS calls,
            COUNT(*) FILTER (WHERE direction = 'outbound')                  AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')                   AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected')                    AS connected,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                               AS connect_rate,
            COALESCE(SUM(talk_time), 0)                                     AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status = 'connected'))   AS avg_duration,
            COUNT(*) FILTER (WHERE talk_time > $3)                          AS productive,
            COUNT(DISTINCT client_number)                                   AS unique_leads,
            COUNT(DISTINCT start_time::date)                                AS active_days
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
          AND ($4::text IS NULL OR LOWER(agent_name) LIKE '%' || LOWER($4) || '%')
          AND ($5::text IS NULL OR campaign_name = $5)
        GROUP BY agent_name, agent_number
        ORDER BY {order} DESC
        """,
        dates.from_date, dates.to_date, productive_threshold, search, campaign,
    )
    return [dict(r) for r in rows]


@router.get("/{agent_number}/profile")
async def employee_profile(
    agent_number: str,
    dates: DateRange = Depends(),
    productive_threshold: int = Query(default=60),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Individual employee KPI cards and team membership."""
    row = await pool.fetchrow(
        f"""
        SELECT
            agent_name,
            agent_number,
            COUNT(*)                                                        AS total_calls,
            COUNT(*) FILTER (WHERE direction = 'outbound')                  AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')                   AS incoming,
            COUNT(*) FILTER (WHERE status = 'missed')                       AS missed,
            COUNT(*) FILTER (WHERE status = 'connected')                    AS connected,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                               AS connect_rate,
            COALESCE(SUM(talk_time), 0)                                     AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status = 'connected'))   AS avg_duration,
            COUNT(*) FILTER (WHERE talk_time > $3)                          AS productive,
            COUNT(DISTINCT client_number)                                   AS unique_leads,
            COUNT(DISTINCT start_time::date)                                AS active_days
        FROM calls
        WHERE agent_number = $1
          AND start_time::date BETWEEN $2 AND $4
          AND {_NO_BLACKLIST}
        GROUP BY agent_name, agent_number
        """,
        agent_number, dates.from_date, productive_threshold, dates.to_date,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Employee not found")

    teams = await pool.fetch(
        "SELECT t.id, t.name FROM teams t JOIN team_members tm ON t.id = tm.team_id WHERE tm.agent_number = $1",
        agent_number,
    )
    return {**dict(row), "teams": [dict(t) for t in teams]}


@router.get("/{agent_number}/activity")
async def employee_activity(
    agent_number: str,
    dates: DateRange = Depends(),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Daily call activity chart for one employee."""
    rows = await pool.fetch(
        f"""
        SELECT
            start_time::date                                        AS day,
            COUNT(*) FILTER (WHERE direction = 'outbound')         AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')          AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected')           AS connected
        FROM calls
        WHERE agent_number = $1
          AND start_time::date BETWEEN $2 AND $3
          AND {_NO_BLACKLIST}
        GROUP BY day
        ORDER BY day
        """,
        agent_number, dates.from_date, dates.to_date,
    )
    return [dict(r) for r in rows]


@router.get("/{agent_number}/calls")
async def employee_calls(
    agent_number: str,
    dates: DateRange = Depends(),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, le=100),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Paginated call history for one employee."""
    offset = (page - 1) * limit

    rows = await pool.fetch(
        f"""
        SELECT
            call_id, client_number, direction, status, disposition,
            start_time, call_duration, talk_time, campaign_name, recording_url
        FROM calls
        WHERE agent_number = $1
          AND start_time::date BETWEEN $2 AND $3
          AND {_NO_BLACKLIST}
        ORDER BY start_time DESC
        LIMIT $4 OFFSET $5
        """,
        agent_number, dates.from_date, dates.to_date, limit, offset,
    )
    total = await pool.fetchval(
        f"""
        SELECT COUNT(*) FROM calls
        WHERE agent_number = $1
          AND start_time::date BETWEEN $2 AND $3
          AND {_NO_BLACKLIST}
        """,
        agent_number, dates.from_date, dates.to_date,
    )
    return {"total": total, "page": page, "limit": limit, "results": [dict(r) for r in rows]}
