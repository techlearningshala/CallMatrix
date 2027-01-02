import asyncpg
import auth
import logging
from fastapi import APIRouter, Depends, Query
from deps import TimeWindow, get_pool
from typing import Optional
import permissions

router = APIRouter()
log = logging.getLogger(__name__)

@router.get("")
async def missed_calls_summary(
    window: TimeWindow = Depends(),
    from_date: str = Query(...),
    to_date: str = Query(...),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    team_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None),
    team_leader: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    from datetime import date as _date
    from_date = _date.fromisoformat(from_date) if isinstance(from_date, str) else from_date
    to_date = _date.fromisoformat(to_date) if isinstance(to_date, str) else to_date
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    
    # Build source condition
    if source == "smartflo":
        src_cond = "AND source = 'smartflo'"
    elif source == "callyzer":
        src_cond = "AND source = 'callyzer'"
    else:
        src_cond = ""

    # Build hierarchy filter for missed_agents
    if agent_names:
        safe = ",".join(f"'{n.replace(chr(39), chr(39)*2)}'" for n in agent_names)
        agent_filter = f"AND missed_agent_name IN ({safe})"
    else:
        agent_filter = ""
    
    # Team leader filter
    if team_leader:
        tl_safe = team_leader.replace(chr(39), chr(39)*2)
        tl_filter = f"AND missed_agent_name IN (SELECT u.name FROM users u JOIN users tl ON u.reporting_to = tl.id WHERE tl.name = '{tl_safe}')"
        agent_filter = agent_filter + " " + tl_filter
    
    # Team leader filter
    if team_leader:
        tl_safe = team_leader.replace(chr(39), chr(39)*2)
        tl_filter = f"AND missed_agent_name IN (SELECT u.name FROM users u JOIN users tl ON u.reporting_to = tl.id WHERE tl.name = '{tl_safe}')"
        agent_filter = agent_filter + " " + tl_filter

    rows = await pool.fetch(f"""
        WITH inbound_missed AS (
            SELECT 
                client_number,
                start_time,
                start_time AT TIME ZONE 'Asia/Kolkata' as missed_at_ist,
                source,
                CASE 
                    WHEN source = 'smartflo' THEN
                        (SELECT jsonb_array_elements(raw::jsonb->'missed_agents')->>'name' LIMIT 1)
                    ELSE agent_name
                END as missed_agent_name,
                CASE 
                    WHEN source = 'smartflo' THEN
                        (SELECT jsonb_array_elements(raw::jsonb->'missed_agents')->>'number' LIMIT 1)
                    ELSE agent_number
                END as missed_agent_number
            FROM unified_calls
            WHERE direction = 'inbound'
            AND status = 'missed'
            AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
            {window.sql()}
            {src_cond}
        ),
        callbacks AS (
            SELECT 
                client_number,
                MIN(start_time) as first_callback_time,
                MAX(CASE WHEN status = 'connected' THEN start_time END) as first_connected_time,
                COUNT(*) as callback_attempts,
                MAX(CASE WHEN status = 'connected' THEN agent_name END) as connected_agent,
                MAX(status) FILTER (WHERE status = 'connected') as callback_status
            FROM unified_calls
            WHERE direction = 'outbound'
            AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $3
            {src_cond}
            GROUP BY client_number
        )
        SELECT 
            im.client_number,
            im.missed_at_ist,
            im.missed_agent_name,
            im.missed_agent_number,
            im.source,
            cb.callback_attempts,
            cb.first_callback_time AT TIME ZONE 'Asia/Kolkata' as first_callback_ist,
            cb.first_connected_time AT TIME ZONE 'Asia/Kolkata' as first_connected_ist,
            cb.connected_agent,
            CASE 
                WHEN cb.callback_status = 'connected' THEN 'connected'
                WHEN cb.callback_attempts > 0 THEN 'attempted'
                ELSE 'pending'
            END as callback_result,
            CASE 
                WHEN cb.first_callback_time IS NOT NULL THEN
                    EXTRACT(EPOCH FROM (cb.first_callback_time - im.start_time))::int
                ELSE NULL
            END as callback_wait_seconds
        FROM inbound_missed im
        LEFT JOIN callbacks cb ON cb.client_number = im.client_number
            AND cb.first_callback_time > im.start_time
        WHERE 1=1 {agent_filter}
        ORDER BY im.start_time DESC
    """, from_date, to_date, to_date)

    results = [dict(r) for r in rows]

    # Apply status filter
    if status_filter:
        results = [r for r in results if r['callback_result'] == status_filter]

    # Summary stats
    total = len(results)
    connected = sum(1 for r in results if r['callback_result'] == 'connected')
    attempted = sum(1 for r in results if r['callback_result'] == 'attempted')
    pending = sum(1 for r in results if r['callback_result'] == 'pending')
    
    wait_times = [r['callback_wait_seconds'] for r in results if r['callback_wait_seconds'] is not None]
    avg_wait = int(sum(wait_times) / len(wait_times)) if wait_times else 0

    return {
        "summary": {
            "total_missed": total,
            "connected": connected,
            "attempted": attempted,
            "pending": pending,
            "callback_rate": round(connected / total * 100, 1) if total else 0,
            "avg_callback_seconds": avg_wait,
        },
        "results": results
    }


@router.get("/logs/{client_number}")
async def missed_call_logs(
    client_number: str,
    from_date: str = Query(...),
    to_date: str = Query(...),
    source: str = Query(default="all"),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get full call timeline for a specific client number."""
    from datetime import date as _date
    from_date = _date.fromisoformat(from_date) if isinstance(from_date, str) else from_date
    to_date = _date.fromisoformat(to_date) if isinstance(to_date, str) else to_date

    if source == "smartflo":
        src_cond = "AND source = 'smartflo'"
    elif source == "callyzer":
        src_cond = "AND source = 'callyzer'"
    else:
        src_cond = ""

    rows = await pool.fetch(f"""
        SELECT 
            call_id,
            agent_name,
            direction,
            status,
            start_time AT TIME ZONE 'Asia/Kolkata' as call_time_ist,
            call_duration,
            talk_time,
            source
        FROM unified_calls
        WHERE client_number = $1
        AND (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3
        {src_cond}
        ORDER BY start_time
    """, client_number, from_date, to_date)

    return [dict(r) for r in rows]
