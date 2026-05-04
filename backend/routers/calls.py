from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, Query

import auth
from deps import DateRange, get_pool

router = APIRouter()

_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"


@router.get("")
async def call_log(
    dates: DateRange = Depends(),
    agent: Optional[str] = Query(default=None, description="Filter by agent_number"),
    direction: Optional[str] = Query(default=None, description="inbound | outbound"),
    search: Optional[str] = Query(default=None, description="Search agent name or client number"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, le=200),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Paginated call log with filters. Powers the Call Log page."""
    offset = (page - 1) * limit

    rows = await pool.fetch(
        f"""
        SELECT
            call_id, agent_name, agent_number, client_number,
            direction, status, disposition,
            start_time, call_duration, talk_time,
            campaign_name, recording_url
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND (
              $5::text IS NULL
              OR agent_name    ILIKE '%' || $5 || '%'
              OR client_number ILIKE '%' || $5 || '%'
          )
        ORDER BY start_time DESC
        LIMIT $6 OFFSET $7
        """,
        dates.from_date, dates.to_date, agent, direction, search, limit, offset,
    )

    total = await pool.fetchval(
        f"""
        SELECT COUNT(*) FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND (
              $5::text IS NULL
              OR agent_name    ILIKE '%' || $5 || '%'
              OR client_number ILIKE '%' || $5 || '%'
          )
        """,
        dates.from_date, dates.to_date, agent, direction, search,
    )

    # Summary stats shown above the table (total, connected, avg duration)
    stats = await pool.fetchrow(
        f"""
        SELECT
            COUNT(*)                                           AS total,
            COUNT(*) FILTER (WHERE status = 'connected')      AS connected,
            ROUND(AVG(call_duration))                         AS avg_duration
        FROM calls
        WHERE start_time::date BETWEEN $1 AND $2
          AND {_NO_BLACKLIST}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND (
              $5::text IS NULL
              OR agent_name    ILIKE '%' || $5 || '%'
              OR client_number ILIKE '%' || $5 || '%'
          )
        """,
        dates.from_date, dates.to_date, agent, direction, search,
    )

    return {
        "stats": dict(stats),
        "total": total,
        "page": page,
        "limit": limit,
        "results": [dict(r) for r in rows],
    }
