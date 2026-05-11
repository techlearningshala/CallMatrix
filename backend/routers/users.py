import auth
from typing import Optional
import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import auth
from deps import get_pool

router = APIRouter()

class UserCreate(BaseModel):
    name: str
    email: str
    role_id: int
    team_id: Optional[int] = None
    agent_number: Optional[str] = None
    reporting_to: Optional[int] = None
    password: Optional[str] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    role_id: Optional[int] = None
    team_id: Optional[int] = None
    agent_number: Optional[str] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None
    reporting_to: Optional[int] = None
    password: Optional[str] = None

@router.get("/roles")
async def list_roles(pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    rows = await pool.fetch("SELECT id, name, level FROM roles ORDER BY level")
    return [dict(r) for r in rows]

@router.get("")
async def list_users(pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    rows = await pool.fetch("""
        SELECT u.id, u.name, u.email, u.agent_number, u.is_active, u.created_at, u.reporting_to,
               r.id as role_id, r.name as role_name, r.level as role_level,
               t.id as team_id, t.name as team_name,
               m.name as reporting_to_name
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN teams t ON u.team_id = t.id
        LEFT JOIN users m ON u.reporting_to = m.id
        ORDER BY r.level, u.name
    """)
    return [dict(r) for r in rows]

@router.post("", status_code=201)
async def create_user(body: UserCreate, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    try:
        row = await pool.fetchrow("""
            INSERT INTO users (name, email, role_id, team_id, agent_number)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id, name, email, role_id, team_id, agent_number, is_active, created_at
        """, body.name, body.email, body.role_id, body.team_id, body.agent_number)
        return dict(row)
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Email already exists")

@router.put("/{user_id}")
async def update_user(user_id: int, body: UserUpdate, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    existing = await pool.fetchrow("SELECT * FROM users WHERE id = $1", user_id)
    if not existing:
        raise HTTPException(status_code=404, detail="User not found")
    pw_hash = auth.hash_password(body.password) if hasattr(body, "password") and body.password else None
    row = await pool.fetchrow("""
        UPDATE users SET
            name          = COALESCE($1, name),
            email         = COALESCE($2, email),
            role_id       = COALESCE($3, role_id),
            team_id       = COALESCE($4, team_id),
            agent_number  = COALESCE($5, agent_number),
            is_active     = COALESCE($6, is_active),
            password_hash = CASE WHEN $8::text IS NOT NULL THEN $8::text ELSE password_hash END
        WHERE id = $7
        RETURNING id, name, email, role_id, team_id, agent_number, is_active
    """, body.name, body.email, body.role_id, body.team_id, body.agent_number, body.is_active, user_id, pw_hash)
    return dict(row)

@router.delete("/{user_id}", status_code=204)
async def delete_user(user_id: int, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    result = await pool.execute("DELETE FROM users WHERE id = $1", user_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="User not found")
