from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

import auth
from deps import DateRange, get_pool

router = APIRouter()

_NO_BLACKLIST = "client_number NOT IN (SELECT phone_number FROM blacklisted_numbers)"


class TeamCreate(BaseModel):
    name: str


class MemberAdd(BaseModel):
    agent_name: str
    agent_number: Optional[str] = None


@router.get("")
async def list_teams(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """All teams with their members."""
    teams = await pool.fetch("SELECT id, name, created_at FROM teams ORDER BY name")
    result = []
    for team in teams:
        members = await pool.fetch(
            "SELECT agent_number, agent_name FROM team_members WHERE team_id = $1 ORDER BY agent_name",
            team["id"],
        )
        result.append({**dict(team), "members": [dict(m) for m in members]})
    return result


@router.post("", status_code=201)
async def create_team(
    body: TeamCreate,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    try:
        row = await pool.fetchrow(
            "INSERT INTO teams (name) VALUES ($1) RETURNING id, name, created_at",
            body.name,
        )
        return {**dict(row), "members": []}
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Team name already exists")


@router.put("/{team_id}")
async def update_team(
    team_id: int,
    body: TeamCreate,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    row = await pool.fetchrow(
        "UPDATE teams SET name = $1 WHERE id = $2 RETURNING id, name",
        body.name, team_id,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Team not found")
    return dict(row)


@router.delete("/{team_id}", status_code=204)
async def delete_team(
    team_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    result = await pool.execute("DELETE FROM teams WHERE id = $1", team_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Team not found")


@router.post("/{team_id}/members", status_code=201)
async def add_member(
    team_id: int,
    body: MemberAdd,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    exists = await pool.fetchval("SELECT id FROM teams WHERE id = $1", team_id)
    if not exists:
        raise HTTPException(status_code=404, detail="Team not found")

    exists = await pool.fetchval(
        "SELECT 1 FROM team_members WHERE team_id = $1 AND agent_name = $2",
        team_id, body.agent_name
    )
    if exists:
        await pool.execute(
            "UPDATE team_members SET agent_number = $3 WHERE team_id = $1 AND agent_name = $2",
            team_id, body.agent_name, body.agent_number
        )
    else:
        await pool.execute(
            "INSERT INTO team_members (team_id, agent_name, agent_number) VALUES ($1, $2, $3)",
            team_id, body.agent_name, body.agent_number
        )
    return {"team_id": team_id, "agent_name": body.agent_name, "agent_number": body.agent_number}


@router.delete("/{team_id}/members/{agent_name}", status_code=204)
async def remove_member(
    team_id: int,
    agent_name: str,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    result = await pool.execute(
        "DELETE FROM team_members WHERE team_id = $1 AND agent_name = $2",
        team_id, agent_name,
    )
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Member not found in team")


@router.get("/campaigns")
async def campaign_performance(
    dates: DateRange = Depends(),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Campaign performance breakdown for the Teams > Campaigns tab."""
    rows = await pool.fetch(
        f"""
        SELECT
            campaign_name,
            COUNT(*)                                                        AS calls,
            COUNT(*) FILTER (WHERE status = 'connected')                    AS connected,
            ROUND(
                COUNT(*) FILTER (WHERE status = 'connected') * 100.0
                / NULLIF(COUNT(*), 0), 1
            )                                                               AS connect_rate,
            COALESCE(SUM(talk_time), 0)                                     AS talk_time,
            COUNT(DISTINCT agent_number)                                    AS agents,
            COUNT(DISTINCT client_number)                                   AS unique_leads
        FROM calls
        WHERE (start_time AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2
          {dates.sql()}
          AND campaign_name IS NOT NULL
          AND {_NO_BLACKLIST}
        GROUP BY campaign_name
        ORDER BY calls DESC
        """,
        dates.from_date, dates.to_date,
    )
    return [dict(r) for r in rows]
