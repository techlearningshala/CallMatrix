from typing import Optional

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

import auth
from deps import get_pool

router = APIRouter()


class TargetSet(BaseModel):
    target_type: str       # e.g. "daily_calls", "talk_time", "productive_threshold"
    value: int
    team_id: Optional[int] = None  # None = org-wide target


class BlacklistAdd(BaseModel):
    phone_number: str
    reason: Optional[str] = None


@router.get("/targets")
async def list_targets(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    rows = await pool.fetch(
        """
        SELECT dt.id, dt.target_type, dt.value, dt.team_id, t.name AS team_name
        FROM daily_targets dt
        LEFT JOIN teams t ON dt.team_id = t.id
        ORDER BY dt.team_id NULLS FIRST, dt.target_type
        """
    )
    return [dict(r) for r in rows]


@router.post("/targets", status_code=201)
async def set_target(
    body: TargetSet,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    # IS NOT DISTINCT FROM handles NULL team_id correctly (NULL-safe equality)
    existing_id = await pool.fetchval(
        "SELECT id FROM daily_targets WHERE target_type = $1 AND team_id IS NOT DISTINCT FROM $2",
        body.target_type, body.team_id,
    )
    if existing_id:
        row = await pool.fetchrow(
            "UPDATE daily_targets SET value = $1, updated_at = NOW() WHERE id = $2 RETURNING id, target_type, value, team_id",
            body.value, existing_id,
        )
    else:
        row = await pool.fetchrow(
            "INSERT INTO daily_targets (target_type, value, team_id) VALUES ($1, $2, $3) RETURNING id, target_type, value, team_id",
            body.target_type, body.value, body.team_id,
        )
    return dict(row)


@router.delete("/targets/{target_id}", status_code=204)
async def delete_target(
    target_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    result = await pool.execute("DELETE FROM daily_targets WHERE id = $1", target_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Target not found")


@router.get("/blacklist")
async def list_blacklist(
    search: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    rows = await pool.fetch(
        """
        SELECT phone_number, reason, created_at
        FROM blacklisted_numbers
        WHERE $1::text IS NULL OR phone_number ILIKE '%' || $1 || '%'
        ORDER BY created_at DESC
        """,
        search,
    )
    return [dict(r) for r in rows]


@router.post("/blacklist", status_code=201)
async def add_to_blacklist(
    body: BlacklistAdd,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    try:
        row = await pool.fetchrow(
            "INSERT INTO blacklisted_numbers (phone_number, reason) VALUES ($1, $2) RETURNING phone_number, reason, created_at",
            body.phone_number, body.reason,
        )
        return dict(row)
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Number already blacklisted")


@router.delete("/blacklist/{phone_number}", status_code=204)
async def remove_from_blacklist(
    phone_number: str,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    result = await pool.execute(
        "DELETE FROM blacklisted_numbers WHERE phone_number = $1", phone_number
    )
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="Number not in blacklist")
