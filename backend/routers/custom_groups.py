import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import auth
from custom_groups import require_group_admin
from deps import get_pool

router = APIRouter()


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)


@router.get("")
async def list_groups(pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    rows = await pool.fetch("SELECT id, name FROM custom_groups ORDER BY id")
    return [dict(row) for row in rows]


@router.post("", status_code=201)
async def create_group(body: GroupCreate, pool: asyncpg.Pool = Depends(get_pool), user: dict = Depends(auth.get_current_user)):
    require_group_admin(user)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Group name is required")
    try:
        row = await pool.fetchrow("INSERT INTO custom_groups (name) VALUES ($1) RETURNING id, name", name)
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Group already exists")
    return dict(row)
