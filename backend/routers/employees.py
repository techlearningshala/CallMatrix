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
    team_leader: Optional[str] = Query(default=None),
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
    fake_dial_filter = """
            COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND status = 'missed'
                AND raw::jsonb->>'description' = 'Call missed'
                AND raw::jsonb->>'reason' != 'c2c_channel_limit_utilized') AS fake_dials,
            COUNT(*) FILTER (WHERE call_type = 'ClickToCall' AND status = 'missed'
                AND raw::jsonb->>'description' = 'Call missed by customer'
                AND raw::jsonb->>'reason' = 'cancel') AS ctc_cancelled,
            COUNT(*) FILTER (WHERE call_type = 'ClickToCall') AS ctc_total,""" if source != "callyzer" else """
            0 AS fake_dials,
            0 AS ctc_cancelled,
            0 AS ctc_total,"""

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
            {fake_dial_filter}
            MAX(tl.name) AS team_leader,
            MAX(mgr.name) AS manager,
            
            MAX(r.name) AS role_name,
            COUNT(DISTINCT (start_time AT TIME ZONE 'Asia/Kolkata')::date) AS active_days,
            MIN(start_time AT TIME ZONE 'Asia/Kolkata') AS first_call,
            MAX(start_time AT TIME ZONE 'Asia/Kolkata') AS last_call
        FROM {t}
        LEFT JOIN users u ON LOWER(u.name) = LOWER({t}.agent_name) AND u.is_active = true
        LEFT JOIN users tl ON tl.id = u.reporting_to
        LEFT JOIN users mgr ON mgr.id = tl.reporting_to
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql()}
          AND {_blacklist(source)}
          AND ($4::text IS NULL OR LOWER(agent_name) LIKE '%' || LOWER($4) || '%')
          {campaign_filter}
          {team_filter}
          {f"AND tl.name = '{team_leader.replace(chr(39), chr(39)*2)}' " if team_leader else ""}
        GROUP BY agent_name, tl.name, mgr.name, r.name
        ORDER BY {order} DESC
    """

    if source == "smartflo":
        rows = await pool.fetch(sql, dates.from_date, dates.to_date, productive_threshold, search, campaign)
    else:
        rows = await pool.fetch(sql, dates.from_date, dates.to_date, productive_threshold, search)

    results = []
    for r in rows:
        d = dict(r)
        calls = d.get("calls", 0) or 0
        talk_mins = (d.get("talk_time", 0) or 0) / 60.0
        fake = d.get("fake_dials", 0) or 0
        d["net_points"] = round(calls + talk_mins - fake, 1)
        results.append(d)
    return results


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
            MAX(tl.name) AS team_leader,
            MAX(mgr.name) AS manager,
            
            MAX(r.name) AS role_name,
            COUNT(DISTINCT (start_time AT TIME ZONE 'Asia/Kolkata')::date) AS active_days,
            MIN(start_time AT TIME ZONE 'Asia/Kolkata') AS first_call,
            MAX(start_time AT TIME ZONE 'Asia/Kolkata') AS last_call
        FROM {t}
        LEFT JOIN users u ON LOWER(u.name) = LOWER({t}.agent_name) AND u.is_active = true
        LEFT JOIN users tl ON tl.id = u.reporting_to
        LEFT JOIN users mgr ON mgr.id = tl.reporting_to
        LEFT JOIN roles r ON r.id = u.role_id
        WHERE {t}.agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $4
          {dates.sql()}
          AND {_blacklist(source)}
        GROUP BY {t}.agent_name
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
            (start_time AT TIME ZONE 'Asia/Kolkata')::date AS day,
            COUNT(*) FILTER (WHERE direction = 'outbound') AS outgoing,
            COUNT(*) FILTER (WHERE direction = 'inbound') AS incoming,
            COUNT(*) FILTER (WHERE status = 'connected') AS connected
        FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3
          {dates.sql()}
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
          AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3
          {dates.sql()}
          AND {_blacklist(source)}
        ORDER BY start_time DESC
        LIMIT $4 OFFSET $5
    """
    rows      = await pool.fetch(sql, agent_number, dates.from_date, dates.to_date, limit, offset)
    total_sql = f"""
        SELECT COUNT(*) FROM {t}
        WHERE agent_name = (SELECT agent_name FROM {t} WHERE agent_number = $1 LIMIT 1)
          AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3
          {dates.sql()}
          AND {_blacklist(source)}
    """
    total = await pool.fetchval(total_sql, agent_number, dates.from_date, dates.to_date)
    return {"total": total, "page": page, "limit": limit, "results": [dict(r) for r in rows]}

@router.get("/attendance")
async def attendance(
    dates: DateRange = Depends(),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    t = _source_table(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)

    from_date, to_date = dates.from_date, dates.to_date
    rows = await pool.fetch(f"""
        SELECT
            agent_name,
            (start_time AT TIME ZONE 'Asia/Kolkata')::date AS call_date,
            COUNT(*)                                        AS calls,
            COALESCE(SUM(talk_time), 0) / 60.0             AS talk_minutes
        FROM {t}
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql()}
          AND {_NO_BLACKLIST}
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
        points = calls + mins
        if name not in agents:
            agents[name] = {}
        agents[name][d] = {
            "calls": calls,
            "talk_minutes": round(mins, 1),
            "points": round(points, 1),
            "present": points >= 320
        }

    return {
        "dates": dates,
        "agents": [
            {
                "agent_name": name,
                "days": data,
                "present_count": sum(1 for d in data.values() if d["present"]),
                "absent_count": len(dates) - sum(1 for d in data.values() if d["present"]),
                "total_points": round(sum(d["points"] for d in data.values()), 1)
            }
            for name, data in sorted(agents.items())
        ]
    }

@router.get("/team-leaders")
async def get_team_leaders(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get team leaders visible to current user based on hierarchy."""
    role_level = _user.get("role_level", 5)
    user_id = int(_user.get("sub", 0))
    
    if role_level <= 2:
        # Admin/Super Admin - all team leads
        rows = await pool.fetch("""
            SELECT u.id, u.name FROM users u
            JOIN roles r ON u.role_id = r.id
            WHERE r.level = 4 AND u.is_active = true
            ORDER BY u.name
        """)
    elif role_level in (3, 25):  # Manager or Director
        # Manager - only team leads reporting to them
        rows = await pool.fetch("""
            SELECT id, name FROM users
            WHERE reporting_to = $1 AND is_active = true
            AND role_id IN (SELECT id FROM roles WHERE level = 4)
            ORDER BY name
        """, user_id)
    else:
        rows = []
    
    return [dict(r) for r in rows]


@router.get("/daily-breakdown")
async def daily_breakdown(
    dates: DateRange = Depends(),
    source: str = Query(default="all"),
    team_id: Optional[int] = Query(default=None),
    team_leader: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get per-agent per-day metrics for export."""
    from datetime import date as _date
    t = _source_table(source)
    bl = _blacklist(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)
    team_filter = team_filter.replace("AND agent_name", "AND l.agent_name")

    if team_leader:
        tl_safe = team_leader.replace("'", "''")
        tl_filter = f"AND l.agent_name IN (SELECT u.name FROM users u JOIN users tl ON u.reporting_to = tl.id WHERE tl.name = '{tl_safe}')"
        team_filter = (team_filter + " " + tl_filter) if team_filter else tl_filter

    search_filter = f"AND l.agent_name ILIKE '%{search.replace(chr(39), chr(39)*2)}%'" if search else ""

    fake_filter = ""
    if source in ("smartflo", "all"):
        fake_filter = """
            COUNT(*) FILTER (WHERE l.call_type = 'ClickToCall' AND l.status = 'missed'
                AND l.raw::jsonb->>'description' = 'Call missed'
                AND l.raw::jsonb->>'reason' != 'c2c_channel_limit_utilized') AS fake_dials"""
    else:
        fake_filter = "0 AS fake_dials"

    rows = await pool.fetch(f"""
        SELECT
            l.agent_name,
            (l.start_time AT TIME ZONE 'Asia/Kolkata')::date AS call_date,
            COUNT(*) AS calls,
            COUNT(*) FILTER (WHERE l.direction = 'outbound') AS outgoing,
            COUNT(*) FILTER (WHERE l.direction = 'inbound') AS incoming,
            COUNT(*) FILTER (WHERE l.status = 'connected') AS connected,
            ROUND(COUNT(*) FILTER (WHERE l.status = 'connected') * 100.0 / NULLIF(COUNT(*), 0), 1) AS connect_rate,
            COALESCE(SUM(l.talk_time), 0) AS talk_time,
            COUNT(*) FILTER (WHERE l.talk_time >= $3) AS productive,
            MIN(l.start_time AT TIME ZONE 'Asia/Kolkata') AS first_call,
            MAX(l.start_time AT TIME ZONE 'Asia/Kolkata') AS last_call,
            (array_agg(l.start_time AT TIME ZONE 'Asia/Kolkata' ORDER BY l.start_time ASC))[2] AS second_call,
            {fake_filter}
        FROM {t} l
        WHERE (l.start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql('l.start_time')}
          AND {bl}
          AND l.agent_name IS NOT NULL
          {team_filter}
          {search_filter}
        GROUP BY l.agent_name, call_date
        ORDER BY l.agent_name, call_date
    """, dates.from_date, dates.to_date,
        int(__import__("os").getenv("PRODUCTIVE_THRESHOLD", "60")))

    # Restructure into agent -> date -> metrics
    result: dict = {}
    for row in rows:
        name = row["agent_name"]
        d = str(row["call_date"])
        fake = int(row["fake_dials"] or 0)
        calls = int(row["calls"])
        talk_mins = round(float(row["talk_time"]) / 60, 1)
        if name not in result:
            result[name] = {}
        result[name][d] = {
            "calls": calls,
            "outgoing": int(row["outgoing"]),
            "incoming": int(row["incoming"]),
            "connected": int(row["connected"]),
            "connect_rate": float(row["connect_rate"] or 0),
            "talk_mins": talk_mins,
            "productive": int(row["productive"]),
            "fake_dials": fake,
            "net_points": round(calls + talk_mins - fake, 1),
            "first_call": str(row["first_call"]) if row["first_call"] else None,
            "second_call": str(row["second_call"]) if row["second_call"] else None,
            "last_call": str(row["last_call"]) if row["last_call"] else None,
        }
    return result


@router.get("/second-calls")
async def get_second_calls(
    dates: DateRange = Depends(),
    source: str = Query(default="all"),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get second call time per agent efficiently using ROW_NUMBER."""
    from datetime import date as _date
    t = _source_table(source)
    rows = await pool.fetch(f"""
        SELECT agent_name, start_time AT TIME ZONE 'Asia/Kolkata' AS second_call
        FROM (
            SELECT agent_name, start_time,
                   ROW_NUMBER() OVER (PARTITION BY agent_name ORDER BY start_time ASC) AS rn
            FROM {t}
            WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
            AND agent_name IS NOT NULL
            {dates.sql()}
        ) ranked
        WHERE rn = 2
    """, dates.from_date, dates.to_date)
    
    return {r["agent_name"]: str(r["second_call"]) for r in rows}
