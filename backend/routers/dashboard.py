from datetime import date, timedelta

import asyncpg
from fastapi import APIRouter, Depends, Query

import auth
from deps import DateRange, get_pool

router = APIRouter()

# Applied to every analytics query — excluded numbers don't appear in any metric
_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"


@router.get("/summary")
async def summary(
    dates: DateRange = Depends(),
    productive_threshold: int = Query(default=60),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """KPI cards for the Overview tab."""
    row = await pool.fetchrow(
        f"""
        SELECT
            COUNT(*)                                                            AS total_calls,
            COUNT(*) FILTER (WHERE direction = 'inbound')                      AS incoming,
            COUNT(*) FILTER (WHERE direction = 'outbound')                     AS outgoing,
            COUNT(*) FILTER (WHERE status = 'connected')                       AS connected,
            COUNT(*) FILTER (WHERE status = 'missed')                          AS missed,
            COALESCE(SUM(talk_time), 0)                                        AS talk_time_seconds,
            COALESCE(SUM(call_duration) FILTER (WHERE direction = 'inbound'), 0)  AS incoming_duration,
            COALESCE(SUM(call_duration) FILTER (WHERE direction = 'outbound'), 0) AS outgoing_duration,
            COUNT(*) FILTER (WHERE talk_time > $3)                             AS productive_calls,
            COUNT(DISTINCT agent_number)                                       AS active_agents,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                                  AS connect_rate
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
        """,
        dates.from_date, dates.to_date, productive_threshold,
    )
    return dict(row)


@router.get("/comparison")
async def comparison(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Today / Yesterday / Last Week side-by-side comparison."""
    today = date.today()
    yesterday = today - timedelta(days=1)
    last_week_start = today - timedelta(days=today.weekday() + 7)
    last_week_end = last_week_start + timedelta(days=6)

    periods = {
        "today":     (today, today),
        "yesterday": (yesterday, yesterday),
        "last_week": (last_week_start, last_week_end),
    }

    result = {}
    for label, (from_d, to_d) in periods.items():
        row = await pool.fetchrow(
            f"""
            SELECT
                COUNT(*)                                                         AS total_calls,
                COALESCE(SUM(call_duration), 0)                                  AS call_duration,
                COUNT(*) FILTER (WHERE direction = 'inbound')                    AS incoming,
                COALESCE(SUM(call_duration) FILTER (WHERE direction = 'inbound'), 0) AS incoming_duration,
                COUNT(*) FILTER (WHERE direction = 'outbound')                   AS outgoing,
                COALESCE(SUM(call_duration) FILTER (WHERE direction = 'outbound'), 0) AS outgoing_duration,
                COUNT(*) FILTER (WHERE status = 'missed')                        AS missed
            FROM calls
            WHERE start_time::date BETWEEN $1 AND $2
              AND {_NO_BLACKLIST}
            """,
            from_d, to_d,
        )
        result[label] = {
            "period": {"from": str(from_d), "to": str(to_d)},
            **dict(row),
        }

    return result


@router.get("/daily-activity")
async def daily_activity(
    dates: DateRange = Depends(),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Bar chart — outgoing vs incoming calls per day."""
    rows = await pool.fetch(
        f"""
        SELECT
            start_time::date                                    AS day,
            COUNT(*) FILTER (WHERE direction = 'outbound')     AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')      AS incoming
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
        GROUP BY day
        ORDER BY day
        """,
        dates.from_date, dates.to_date,
    )
    return [dict(r) for r in rows]


@router.get("/top-performers")
async def top_performers(
    dates: DateRange = Depends(),
    limit: int = Query(default=10, le=50),
    productive_threshold: int = Query(default=60),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Top performers table on the Activity Board tab."""
    rows = await pool.fetch(
        f"""
        SELECT
            agent_name,
            agent_number,
            COUNT(*)                                                        AS calls,
            COUNT(*) FILTER (WHERE status = 'connected')                    AS connected,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                               AS connect_rate,
            COALESCE(SUM(talk_time), 0)                                     AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status = 'connected'))   AS avg_duration,
            COUNT(*) FILTER (WHERE talk_time > $3)                          AS productive,
            COUNT(DISTINCT client_number)                                   AS leads
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
        GROUP BY agent_name, agent_number
        ORDER BY calls DESC
        LIMIT $4
        """,
        dates.from_date, dates.to_date, productive_threshold, limit,
    )
    return [dict(r) for r in rows]


@router.get("/teams-summary")
async def teams_summary(
    dates: DateRange = Depends(),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Teams strip at the bottom of the overview dashboard."""
    rows = await pool.fetch(
        f"""
        SELECT
            t.id,
            t.name,
            COUNT(c.call_id)                                                AS calls,
            COUNT(c.call_id) FILTER (WHERE c.status = 'connected')         AS connected,
            ROUND(
                COUNT(c.call_id) FILTER (WHERE c.status = 'connected') * 100.0
                / NULLIF(COUNT(c.call_id), 0), 1
            )                                                               AS connect_rate
        FROM teams t
        LEFT JOIN team_members tm ON t.id = tm.team_id
        LEFT JOIN calls c
            ON  c.agent_number = tm.agent_number
            AND c.start_time::date BETWEEN $1 AND $2
            AND c.client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)
        GROUP BY t.id, t.name
        ORDER BY calls DESC
        """,
        dates.from_date, dates.to_date,
    )
    return [dict(r) for r in rows]
