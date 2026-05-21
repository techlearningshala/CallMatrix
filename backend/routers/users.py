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
    role_level = _user.get("role_level", 5)
    # Operations (level 6) cannot see Super Admin (1) and Admin (2)
    level_filter = "AND r.level > 2" if role_level == 6 else ""
    rows = await pool.fetch(f"""
        SELECT u.id, u.name, u.email, u.agent_number, u.is_active, u.created_at, u.reporting_to,
               r.id as role_id, r.name as role_name, r.level as role_level,
               t.id as team_id, t.name as team_name,
               m.name as reporting_to_name
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN teams t ON u.team_id = t.id
        LEFT JOIN users m ON u.reporting_to = m.id
        WHERE 1=1 {level_filter}
        ORDER BY r.level, u.name
    """)
    return [dict(r) for r in rows]

@router.post("", status_code=201)
async def create_user(body: UserCreate, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    # Check duplicate name
    existing_name = await pool.fetchval("SELECT id FROM users WHERE LOWER(name) = LOWER($1)", body.name)
    if existing_name:
        raise HTTPException(status_code=409, detail=f"User with name '{body.name}' already exists")
    try:
        pw_hash = auth.hash_password(body.password) if body.password else None
        row = await pool.fetchrow("""
            INSERT INTO users (name, email, role_id, team_id, agent_number, password_hash)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, name, email, role_id, team_id, agent_number, is_active, created_at
        """, body.name, body.email, body.role_id, body.team_id, body.agent_number, pw_hash)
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
            password_hash = CASE WHEN $8::text IS NOT NULL THEN $8::text ELSE password_hash END,
            reporting_to  = $9
        WHERE id = $7
        RETURNING id, name, email, role_id, team_id, agent_number, is_active, reporting_to
    """, body.name, body.email, body.role_id, body.team_id, body.agent_number, body.is_active, user_id, pw_hash, body.reporting_to)
    return dict(row)

@router.delete("/{user_id}", status_code=204)
async def delete_user(user_id: int, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    result = await pool.execute("DELETE FROM users WHERE id = $1", user_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=404, detail="User not found")

@router.get("/permissions")
async def get_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get permissions for current user's role."""
    role_id = _user.get("role_id", 4)
    rows = await pool.fetch("""
        SELECT page, can_view, can_export, can_edit, can_view_phone
        FROM role_permissions WHERE role_id = $1
    """, role_id)
    return {r["page"]: {"view": r["can_view"], "export": r["can_export"], "edit": r["can_edit"], "view_phone": bool(r["can_view_phone"])} for r in rows}

@router.get("/permissions/all")
async def get_all_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get all role permissions (Super Admin only)."""
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    rows = await pool.fetch("""
        SELECT r.id as role_id, r.name as role_name, r.level,
               p.page, p.can_view, p.can_export, p.can_edit, COALESCE(p.can_view_phone, true) as can_view_phone
        FROM roles r
        LEFT JOIN role_permissions p ON r.id = p.role_id
        ORDER BY r.level, p.page
    """)
    result = {}
    for row in rows:
        role = row["role_name"]
        if role not in result:
            result[role] = {"role_id": row["role_id"], "level": row["level"], "pages": {}}
        if row["page"]:
            result[role]["pages"][row["page"]] = {
                "view": row["can_view"], "export": row["can_export"], "edit": row["can_edit"], "view_phone": row["can_view_phone"]
            }
    return result

@router.put("/permissions/{role_id}/{page}")
async def update_permission(
    role_id: int, page: str,
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Update permission for a role+page (Super Admin only)."""
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    await pool.execute("""
        INSERT INTO role_permissions (role_id, page, can_view, can_export, can_edit, can_view_phone)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (role_id, page) DO UPDATE SET
            can_view = $3, can_export = $4, can_edit = $5, can_view_phone = $6
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", True))
    return {"status": "updated"}

@router.get("/permissions")
async def get_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get permissions for current user's role."""
    role_id = _user.get("role_id", 4)
    rows = await pool.fetch("""
        SELECT page, can_view, can_export, can_edit, can_view_phone
        FROM role_permissions WHERE role_id = $1
    """, role_id)
    return {r["page"]: {"view": r["can_view"], "export": r["can_export"], "edit": r["can_edit"], "view_phone": bool(r["can_view_phone"])} for r in rows}

@router.get("/permissions/all")
async def get_all_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get all role permissions (Super Admin only)."""
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    rows = await pool.fetch("""
        SELECT r.id as role_id, r.name as role_name, r.level,
               p.page, p.can_view, p.can_export, p.can_edit, COALESCE(p.can_view_phone, true) as can_view_phone
        FROM roles r
        LEFT JOIN role_permissions p ON r.id = p.role_id
        ORDER BY r.level, p.page
    """)
    result = {}
    for row in rows:
        role = row["role_name"]
        if role not in result:
            result[role] = {"role_id": row["role_id"], "level": row["level"], "pages": {}}
        if row["page"]:
            result[role]["pages"][row["page"]] = {
                "view": row["can_view"], "export": row["can_export"], "edit": row["can_edit"], "view_phone": row["can_view_phone"]
            }
    return result

@router.put("/permissions/{role_id}/{page}")
async def update_permission(
    role_id: int, page: str,
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Update permission for a role+page (Super Admin only)."""
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    await pool.execute("""
        INSERT INTO role_permissions (role_id, page, can_view, can_export, can_edit, can_view_phone)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (role_id, page) DO UPDATE SET
            can_view = $3, can_export = $4, can_edit = $5, can_view_phone = $6
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", True))
    return {"status": "updated"}

@router.get("/permissions")
async def get_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    role_id = _user.get("role_id", 4)
    role_level = _user.get("role_level", 5)
    # Super Admin gets all permissions
    if role_level == 1:
        pages = ["dashboard", "employees", "calls", "leads", "teams", "settings"]
        return {p: {"view": True, "export": True, "edit": True, "view_phone": True} for p in pages}
    rows = await pool.fetch(
        "SELECT page, can_view, can_export, can_edit, can_view_phone FROM role_permissions WHERE role_id = $1",
        role_id
    )
    return {r["page"]: {"view": r["can_view"], "export": r["can_export"], "edit": r["can_edit"], "view_phone": bool(r["can_view_phone"])} for r in rows}

@router.get("/permissions/all")
async def get_all_permissions(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    rows = await pool.fetch("""
        SELECT r.id as role_id, r.name as role_name, r.level,
               p.page, p.can_view, p.can_export, p.can_edit, COALESCE(p.can_view_phone, true) as can_view_phone
        FROM roles r LEFT JOIN role_permissions p ON r.id = p.role_id
        ORDER BY r.level, p.page
    """)
    result = {}
    for row in rows:
        role = row["role_name"]
        if role not in result:
            result[role] = {"role_id": row["role_id"], "level": row["level"], "pages": {}}
        if row["page"]:
            result[role]["pages"][row["page"]] = {
                "view": row["can_view"], "export": row["can_export"], "edit": row["can_edit"], "view_phone": row["can_view_phone"]
            }
    return result

@router.put("/permissions/{role_id}/{page}")
async def update_permission(
    role_id: int, page: str,
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    if _user.get("role_level") != 1:
        raise HTTPException(status_code=403, detail="Super Admin only")
    await pool.execute("""
        INSERT INTO role_permissions (role_id, page, can_view, can_export, can_edit, can_view_phone)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (role_id, page) DO UPDATE SET
            can_view = $3, can_export = $4, can_edit = $5, can_view_phone = $6
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", True))
    return {"status": "updated"}
