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
async def call_log(
    dates: DateRange = Depends(),
    agent: Optional[str] = Query(default=None),
    direction: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, le=200),
    source: str = Query(default="all", enum=["all", "smartflo", "callyzer"]),
    call_type: Optional[str] = Query(default=None),
    team_id: Optional[int] = Query(default=None),
    has_recording: Optional[str] = Query(default=None),
    min_duration: Optional[int] = Query(default=None),
    max_duration: Optional[int] = Query(default=None),
    min_talk_time: Optional[int] = Query(default=None),
    max_talk_time: Optional[int] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    offset = (page - 1) * limit
    t = _source_table(source)
    bl = _blacklist(source)
    agent_names = await permissions.get_visible_agent_names(_user, pool)
    team_filter = permissions.build_hierarchy_filter(agent_names, team_id)
    ctf = "AND call_type = '" + call_type.replace("'", "''") + "'" if call_type else ""
    if call_type and source == "callyzer":
        ctf = "AND 1=0"
    rec_filter = "AND recording_url IS NOT NULL AND recording_url != ''" if has_recording == 'yes' else "AND (recording_url IS NULL OR recording_url = '')" if has_recording == 'no' else ""
    dur_filter = ""
    if min_duration: dur_filter += f" AND call_duration >= {min_duration}"
    if max_duration: dur_filter += f" AND call_duration <= {max_duration}"
    if min_talk_time: dur_filter += f" AND talk_time >= {min_talk_time}"
    if max_talk_time: dur_filter += f" AND talk_time <= {max_talk_time}"

    rows = await pool.fetch(
        f"""
        SELECT
            call_id, agent_name, agent_number, client_number,
            direction, status, disposition,
            start_time, call_duration, talk_time,
            recording_url
        FROM {t}
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          AND {bl}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND ($5::text IS NULL OR status = $5)
          AND (
              $6::text IS NULL
              OR agent_name    ILIKE '%' || $6 || '%'
              OR client_number ILIKE '%' || $6 || '%'
          )
          {team_filter}
          {dates.sql()}
          {ctf}
          {dur_filter}
          {rec_filter}
        ORDER BY start_time DESC
        LIMIT $7 OFFSET $8
        """,
        dates.from_date, dates.to_date, agent, direction, status, search, limit, offset,
    )

    total = await pool.fetchval(
        f"""
        SELECT COUNT(*) FROM {t}
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          AND {bl}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND ($5::text IS NULL OR status = $5)
          AND (
              $6::text IS NULL
              OR agent_name    ILIKE '%' || $6 || '%'
              OR client_number ILIKE '%' || $6 || '%'
          )
          {team_filter}
          {dates.sql()}
          {ctf}
          {dur_filter}
          {rec_filter}
        """,
        dates.from_date, dates.to_date, agent, direction, status, search,
    )

    stats = await pool.fetchrow(
        f"""
        SELECT
            COUNT(*)                                           AS total,
            COUNT(*) FILTER (WHERE status = 'connected')      AS connected,
            ROUND(AVG(call_duration))                         AS avg_duration
        FROM {t}
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          AND {bl}
          AND ($3::text IS NULL OR agent_number = $3)
          AND ($4::text IS NULL OR direction = $4)
          AND ($5::text IS NULL OR status = $5)
          AND (
              $6::text IS NULL
              OR agent_name    ILIKE '%' || $6 || '%'
              OR client_number ILIKE '%' || $6 || '%'
          )
          {team_filter}
          {dates.sql()}
          {ctf}
          {dur_filter}
          {rec_filter}
        """,
        dates.from_date, dates.to_date, agent, direction, status, search,
    )

    return {
        "stats": dict(stats),
        "total": total,
        "page": page,
        "limit": limit,
        "results": [dict(r) for r in rows],
    }
