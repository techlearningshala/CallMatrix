import permissions
from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query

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
async def leaderboard(
    dates: DateRange = Depends(),
    search: Optional[str] = Query(default=None),
    campaign: Optional[str] = Query(default=None),
    sort_by: str = Query(default="calls"),
    productive_threshold: int = Query(default=60),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)
    valid_sorts = {"calls", "talk_time", "connect_rate", "productive", "unique_leads"}
    order = sort_by if sort_by in valid_sorts else "calls"
    t     = _source_table(source)

    # campaign filter only applies to smartflo (callyzer has no campaign_name)
    campaign_filter = "AND ($5::text IS NULL OR campaign_name = $5)" if source == "smartflo" else ""

    fake_sql = '0 AS fake_dials, 0 AS ctc_cancelled, 0 AS ctc_total' if source == 'callyzer' else         "COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND status = 'missed' AND raw::jsonb->>'description' = 'Call missed') AS fake_dials, COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND raw::jsonb->>'reason' = 'cancel') AS ctc_cancelled, COUNT(*) FILTER (WHERE call_type = 'ClickToCall') AS ctc_total"
    sql = f"""
        SELECT
            agent_name,
            STRING_AGG(DISTINCT {t}.agent_number, ', ') AS agent_number,
            COUNT(*) AS calls,
            COUNT(*) FILTER (WHERE direction = 'outbound') AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound') AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected') AS connected,
            ROUND(COUNT(*) FILTER (WHERE status = 'connected') * 100.0 / NULLIF(COUNT(*), 0), 1) AS connect_rate,
            COALESCE(SUM(talk_time), 0) AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status = 'connected')) AS avg_duration,
            COUNT(*) FILTER (WHERE talk_time > $3) AS productive,
            COUNT(DISTINCT client_number) AS unique_leads,
            MAX(tl.name) AS team_leader,
            MAX(mgr.name) AS manager,
            MAX(r.name) AS role_name,
            COUNT(DISTINCT start_time::date) AS active_days,
            {fake_sql},
            MIN(start_time AT TIME ZONE 'Asia/Kolkata') AS first_call,
            MAX(start_time AT TIME ZONE 'Asia/Kolkata') AS last_call
        FROM {t}
        LEFT JOIN users u ON u.name = {t}.agent_name AND u.is_active = true
        LEFT JOIN users tl ON tl.id = u.reporting_to
        LEFT JOIN users mgr ON mgr.id = tl.reporting_to
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_blacklist(source)}
          AND ($4::text IS NULL OR LOWER(agent_name) LIKE '%' || LOWER($4) || '%')
          {campaign_filter}
          {team_filter}
        GROUP BY agent_name, tl.name, mgr.name, r.name
        ORDER BY {order} DESC
    """

    if source == "smartflo":
        rows = await pool.fetch(sql, dates.from_date, dates.to_date, productive_threshold, search, campaign)
    else:
        rows = await pool.fetch(sql, dates.from_date, dates.to_date, productive_threshold, search)

    return [dict(r) for r in rows]


@router.get("/{agent_number}/profile")
async def employee_profile(
    agent_number: str,
    dates: DateRange = Depends(),
    productive_threshold: int = Query(default=60),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t   = _source_table(source)
    sql = f"""
        SELECT
            agent_name,
            STRING_AGG(DISTINCT {t}.agent_number, ', ') AS agent_number,
            COUNT(*) AS total_calls,
            COUNT(*) FILTER (WHERE direction = 'outbound') AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound') AS incoming,
            COUNT(*) FILTER (WHERE status = 'missed') AS missed,
            COUNT(*) FILTER (WHERE status = 'connected') AS connected,
            ROUND(COUNT(*) FILTER (WHERE status = 'connected') * 100.0 / NULLIF(COUNT(*), 0), 1) AS connect_rate,
            COALESCE(SUM(talk_time), 0) AS talk_time,
            ROUND(AVG(call_duration) FILTER (WHERE status = 'connected')) AS avg_duration,
            COUNT(*) FILTER (WHERE talk_time > $3) AS productive,
            COUNT(DISTINCT client_number) AS unique_leads,
            COUNT(DISTINCT start_time::date) AS active_days,
            {fake_sql},
            MIN(start_time AT TIME ZONE 'Asia/Kolkata') AS first_call,
            MAX(start_time AT TIME ZONE 'Asia/Kolkata') AS last_call
        FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND start_time::date BETWEEN $2 AND $4
          AND {_blacklist(source)}
        GROUP BY agent_name
    """
    row = await pool.fetchrow(sql, agent_number, dates.from_date, productive_threshold, dates.to_date)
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
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t   = _source_table(source)
    sql = f"""
        SELECT
            start_time::date AS day,
            COUNT(*) FILTER (WHERE direction = 'outbound') AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound') AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected') AS connected
        FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND start_time::date BETWEEN $2 AND $3
          AND {_blacklist(source)}
        GROUP BY day
        ORDER BY day
    """
    rows = await pool.fetch(sql, agent_number, dates.from_date, dates.to_date)
    return [dict(r) for r in rows]


@router.get("/{agent_number}/calls")
async def employee_calls(
    agent_number: str,
    dates: DateRange = Depends(),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, le=100),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t      = _source_table(source)
    offset = (page - 1) * limit
    sql    = f"""
        SELECT
            call_id, client_number, direction, status, disposition,
            start_time, call_duration, talk_time, recording_url
        FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND start_time::date BETWEEN $2 AND $3
          AND {_blacklist(source)}
        ORDER BY start_time DESC
        LIMIT $4 OFFSET $5
    """
    rows      = await pool.fetch(sql, agent_number, dates.from_date, dates.to_date, limit, offset)
    total_sql = f"""
        SELECT COUNT(*) FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND start_time::date BETWEEN $2 AND $3
          AND {_blacklist(source)}
    """
    total = await pool.fetchval(total_sql, agent_number, dates.from_date, dates.to_date)
    return {"total": total, "page": page, "limit": limit, "results": [dict(r) for r in rows]}

@router.get("/attendance")
async def attendance(
    from_date: str = Query(...),
    to_date: str = Query(...),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t = _source_table(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)

    from_date = from_date if hasattr(from_date, "toordinal") else __import__("datetime").date.fromisoformat(from_date)
    to_date = to_date if hasattr(to_date, "toordinal") else __import__("datetime").date.fromisoformat(to_date)
    # For callyzer source, fake_dials not applicable
    ctc_sql = "0 AS fake_dials, 0 AS ctc_cancelled, 0 AS ctc_total" if source in ('callyzer',) else "COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND status = 'missed' AND raw::jsonb->>'description' = 'Call missed' AND (call_type != 'Callyzer')) AS fake_dials, COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND raw::jsonb->>'reason' = 'cancel' AND (call_type != 'Callyzer')) AS ctc_cancelled, COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND (call_type != 'Callyzer')) AS ctc_total"
    rows = await pool.fetch(f"""
        SELECT
            agent_name,
            (start_time AT TIME ZONE 'Asia/Kolkata')::date AS call_date,
            COUNT(*)                                        AS calls,
            COALESCE(SUM(talk_time), 0) / 60.0             AS talk_minutes,
            {ctc_sql}
        FROM {t}
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_blacklist(source)}
          AND agent_name IS NOT NULL
          AND ($3::text IS NULL OR LOWER(agent_name) LIKE '%' || LOWER($3) || '%')
          {team_filter}
        GROUP BY agent_name, call_date
        ORDER BY agent_name, call_date
    """, from_date, to_date, search)

    # Build date range
    from datetime import date, timedelta
    start = from_date if hasattr(from_date, "toordinal") else date.fromisoformat(str(from_date))
    end   = to_date if hasattr(to_date, "toordinal") else date.fromisoformat(str(to_date))
    dates = []
    cur = start
    while cur <= end:
        dates.append(str(cur))
        cur += timedelta(days=1)

    # Group by agent
    agents: dict = {}
    for row in rows:
        name = row["agent_name"]
        d    = str(row["call_date"])
        calls = int(row["calls"])
        mins  = float(row["talk_minutes"])
        fake_dials = int(row.get("fake_dials", 0))
        ctc_cancelled = int(row.get("ctc_cancelled", 0))
        ctc_total = int(row.get("ctc_total", 0))
        points = calls + mins
        net_points = max(points - fake_dials, 0)
        if name not in agents:
            agents[name] = {}
        agents[name][d] = {
            "calls": calls,
            "talk_minutes": round(mins, 1),
            "points": round(points, 1),
            "fake_dials": fake_dials,
            "ctc_cancelled": ctc_cancelled,
            "ctc_total": ctc_total,
            "net_points": round(net_points, 1),
            "present": net_points >= 320
        }

    return {
        "dates": dates,
        "agents": [
            {
                "agent_name": name,
                "days": data,
                "present_count": sum(1 for d in data.values() if d["present"]),
                "absent_count": len(dates) - sum(1 for d in data.values() if d["present"]),
                "total_points": round(sum(d["points"] for d in data.values()), 1),
                "total_net_points": round(sum(d.get("net_points", d["points"]) for d in data.values()), 1),
                "total_fake_dials": sum(d.get("fake_dials", 0) for d in data.values()),
                "total_ctc_cancelled": sum(d.get("ctc_cancelled", 0) for d in data.values()),
                "total_ctc_total": sum(d.get("ctc_total", 0) for d in data.values())
            }
            for name, data in sorted(agents.items())
        ]
    }
