import permissions
from datetime import date, timedelta
from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, Query

import auth
from deps import DateRange, get_pool

router = APIRouter()

_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"
_IST_DATE     = "(start_time AT TIME ZONE 'Asia/Kolkata')::date"
_IST_TIME     = "(start_time AT TIME ZONE 'Asia/Kolkata')::time"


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


def _time_filter(from_time: Optional[str], to_time: Optional[str]) -> str:
    if from_time and to_time:
        return f"AND {_IST_TIME} BETWEEN '{from_time}' AND '{to_time}'"
    return ""

def _call_type_filter(call_type: str) -> str:
    if not call_type or call_type == "all":
        return ""
    safe = call_type.replace("'", "''")
    return f"AND call_type = '{safe}'"

def _team_filter(team_id) -> str:
    if team_id:
        return f"AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {team_id} AND agent_name IS NOT NULL)"
    return ""


@router.get("/summary")
async def summary(
    dates: DateRange = Depends(),
    productive_threshold: int = Query(default=60),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None, description="HH:MM start time"),
    to_time: Optional[str] = Query(default=None, description="HH:MM end time"),
    team_id: Optional[int] = Query(default=None),
    call_type: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t = _source_table(source)
    tf = _time_filter(from_time, to_time)
    ctf = _call_type_filter(call_type)
    # Apply role-based access control
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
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
            COUNT(DISTINCT agent_name)                                         AS active_agents,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                                  AS connect_rate
        FROM {t}
        WHERE {_IST_DATE} BETWEEN $1 AND $2
          AND {_blacklist(source)}
          {tf}
          {teamf}
          {ctf}
        """,
        dates.from_date, dates.to_date, productive_threshold,
    )
    return dict(row)


@router.get("/comparison")
async def comparison(
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None),
    to_time: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t               = _source_table(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
    today           = date.today()
    yesterday       = today - timedelta(days=1)
    last_week_start = today - timedelta(days=today.weekday() + 7)
    last_week_end   = last_week_start + timedelta(days=6)
    tf              = _time_filter(from_time, to_time)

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
                COUNT(*)                                                              AS total_calls,
                COALESCE(SUM(call_duration), 0)                                       AS call_duration,
                COUNT(*) FILTER (WHERE direction = 'inbound')                         AS incoming,
                COALESCE(SUM(call_duration) FILTER (WHERE direction = 'inbound'), 0)  AS incoming_duration,
                COUNT(*) FILTER (WHERE direction = 'outbound')                        AS outgoing,
                COALESCE(SUM(call_duration) FILTER (WHERE direction = 'outbound'), 0) AS outgoing_duration,
                COUNT(*) FILTER (WHERE status = 'missed')                             AS missed,
                COUNT(*) FILTER (WHERE status = 'connected')                          AS connected,
                COUNT(*) FILTER (WHERE talk_time > 60)                                AS productive,
                ROUND(AVG(call_duration) FILTER (WHERE direction = 'outbound'))       AS avg_outbound_duration,
                COUNT(DISTINCT client_number)                                         AS unique_clients
            FROM {t}
            WHERE {_IST_DATE} BETWEEN $1 AND $2
              AND {_blacklist(source)}
              {tf}
              {teamf}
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
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None),
    to_time: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t  = _source_table(source)
    tf = _time_filter(from_time, to_time)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
    rows = await pool.fetch(
        f"""
        SELECT
            {_IST_DATE}                                         AS day,
            COUNT(*) FILTER (WHERE direction = 'outbound')     AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')      AS incoming
        FROM {t}
        WHERE {_IST_DATE} BETWEEN $1 AND $2
          AND {_blacklist(source)}
          {tf}
          {teamf}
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
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None),
    to_time: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t  = _source_table(source)
    tf = _time_filter(from_time, to_time)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
    rows = await pool.fetch(
        f"""
        SELECT
            agent_name,
            STRING_AGG(DISTINCT agent_number, ', ')                         AS agent_number,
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
        FROM {t}
        WHERE {_IST_DATE} BETWEEN $1 AND $2
          AND {_blacklist(source)}
          {tf}
          {teamf}
        GROUP BY agent_name
        ORDER BY calls DESC
        LIMIT $4
        """,
        dates.from_date, dates.to_date, productive_threshold, limit,
    )
    return [dict(r) for r in rows]


@router.get("/teams-summary")
async def teams_summary(
    dates: DateRange = Depends(),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t    = _source_table(source)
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
        LEFT JOIN {t} c
            ON  c.agent_number = tm.agent_number
            AND (c.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
            AND c.client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)
        GROUP BY t.id, t.name
        ORDER BY calls DESC
        """,
        dates.from_date, dates.to_date,
    )
    return [dict(r) for r in rows]


@router.get("/hourly-activity")
async def hourly_activity(
    dates: DateRange = Depends(),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None),
    to_time: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t  = _source_table(source)
    tf = _time_filter(from_time, to_time)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
    rows = await pool.fetch(
        f"""
        SELECT
            EXTRACT(HOUR FROM (start_time AT TIME ZONE 'Asia/Kolkata'))::int AS hour,
            COUNT(*) FILTER (WHERE direction = 'outbound')    AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound')     AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected')      AS connected,
            COALESCE(SUM(talk_time), 0)                        AS talk_time
        FROM {t}
        WHERE {_IST_DATE} BETWEEN $1 AND $2
          AND {_blacklist(source)}
          {tf}
          {teamf}
        GROUP BY hour
        ORDER BY hour
        """,
        dates.from_date, dates.to_date,
    )
    # Fill missing hours with zeros
    data = {r["hour"]: dict(r) for r in rows}
    result = []
    for h in range(24):
        if h in data:
            result.append(data[h])
        else:
            result.append({"hour": h, "outgoing": 0, "incoming": 0, "connected": 0, "talk_time": 0})
    return result


@router.get("/call-distribution")
async def call_distribution(
    dates: DateRange = Depends(),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    from_time: Optional[str] = Query(default=None),
    to_time: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t  = _source_table(source)
    tf = _time_filter(from_time, to_time)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    teamf = permissions.build_hierarchy_filter(agent_names, team_id)
    row = await pool.fetchrow(
        f"""
        SELECT
            COUNT(*) FILTER (WHERE direction = 'inbound')                         AS incoming,
            COUNT(*) FILTER (WHERE direction = 'outbound')                        AS outgoing,
            COUNT(*) FILTER (WHERE status = 'missed')                             AS missed,
            COUNT(*) FILTER (WHERE status = 'connected')                          AS connected,
            COUNT(*)                                                                AS total,
            COALESCE(SUM(call_duration), 0)                                        AS total_duration,
            COALESCE(SUM(call_duration) FILTER (WHERE direction='inbound'), 0)   AS incoming_duration,
            COALESCE(SUM(call_duration) FILTER (WHERE direction='outbound'), 0)  AS outgoing_duration,
            COUNT(DISTINCT client_number)                                           AS unique_clients,
            COUNT(DISTINCT agent_name)                                              AS active_employees,
            ROUND(COUNT(*) FILTER (WHERE status='connected') * 100.0 / NULLIF(COUNT(*),0), 1) AS connect_rate
        FROM {t}
        WHERE {_IST_DATE} BETWEEN $1 AND $2
          AND {_blacklist(source)}
          {tf}
          {teamf}
        """,
        dates.from_date, dates.to_date,
    )
    return dict(row)
