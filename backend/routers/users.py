import auth
from typing import Optional
import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
import auth
from deps import get_pool
from custom_groups import require_group_admin, set_user_groups

router = APIRouter()

def require_user_admin(user: dict) -> None:
    if user.get("role_level") not in (1, 2):
        raise HTTPException(status_code=403, detail="Admin access required for user management")

class UserCreate(BaseModel):
    name: str
    email: str
    role_id: int
    team_id: Optional[int] = None
    agent_number: Optional[str] = None
    reporting_to: Optional[int] = None
    password: Optional[str] = None
    group_ids: Optional[list[int]] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    role_id: Optional[int] = None
    team_id: Optional[int] = None
    agent_number: Optional[str] = None
    is_active: Optional[bool] = None
    reporting_to: Optional[int] = None
    password: Optional[str] = None
    group_ids: Optional[list[int]] = None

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
               m.name as reporting_to_name,
               ARRAY(SELECT gm.group_id FROM custom_group_members gm
                     WHERE gm.user_id = u.id ORDER BY gm.group_id) AS group_ids
        FROM users u
        JOIN roles r ON u.role_id = r.id
        LEFT JOIN teams t ON u.team_id = t.id
        LEFT JOIN users m ON u.reporting_to = m.id
        ORDER BY r.level, u.name
    """)
    return [dict(r) for r in rows]


def send_welcome_email(name: str, email: str, password: str, role_name: str, login_url: str):
    try:
        import smtplib, os
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText
        smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER", "")
        smtp_pass = os.getenv("SMTP_PASSWORD", "")
        from_name = os.getenv("SMTP_FROM_NAME", "CallMatrix")
        company = from_name.replace(" Reports", "").replace(" Report", "")
        html = f"""<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:Arial,sans-serif;">
<div style="max-width:600px;margin:0 auto;padding:24px;">
  <div style="background:linear-gradient(135deg,#6366F1,#8B5CF6);border-radius:12px 12px 0 0;padding:28px 32px;">
    <p style="color:rgba(255,255,255,0.75);font-size:12px;font-weight:600;text-transform:uppercase;margin:0 0 6px;">Welcome to CallMatrix</p>
    <h1 style="color:white;font-size:22px;font-weight:800;margin:0 0 4px;">Your Account is Ready!</h1>
    <p style="color:rgba(255,255,255,0.8);font-size:14px;margin:0;">{company} · Sales Intelligence Platform</p>
  </div>
  <div style="background:white;border-radius:0 0 12px 12px;padding:32px;border:1px solid #e5e7eb;border-top:none;">
    <p style="font-size:14px;color:#374151;margin:0 0 8px;">Dear <strong>{name}</strong>,</p>
    <p style="font-size:14px;color:#6b7280;margin:0 0 24px;">Welcome to <strong>CallMatrix</strong>. Your account has been created. Here are your login credentials:</p>
    <div style="background:#f5f3ff;border:2px solid #e0e7ff;border-radius:10px;padding:20px 24px;margin-bottom:24px;">
      <h3 style="font-size:13px;font-weight:700;color:#6366F1;text-transform:uppercase;margin:0 0 16px;">Login Credentials</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr style="border-bottom:1px solid #e0e7ff;"><td style="padding:8px 0;font-size:13px;color:#6b7280;width:35%;">Platform</td><td style="padding:8px 0;font-size:13px;color:#111827;font-weight:600;">CallMatrix - {company}</td></tr>
        <tr style="border-bottom:1px solid #e0e7ff;"><td style="padding:8px 0;font-size:13px;color:#6b7280;">Your Role</td><td style="padding:8px 0;font-size:13px;color:#111827;font-weight:600;">{role_name}</td></tr>
        <tr style="border-bottom:1px solid #e0e7ff;"><td style="padding:8px 0;font-size:13px;color:#6b7280;">Email</td><td style="padding:8px 0;font-size:13px;color:#111827;font-weight:600;">{email}</td></tr>
        <tr><td style="padding:8px 0;font-size:13px;color:#6b7280;">Password</td><td style="padding:8px 0;font-size:13px;font-family:monospace;background:#f3f4f6;padding:4px 8px;border-radius:4px;font-weight:700;">{password}</td></tr>
      </table>
    </div>
    <div style="text-align:center;margin-bottom:28px;">
      <a href="{login_url}" style="display:inline-block;background:linear-gradient(135deg,#6366F1,#8B5CF6);color:white;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:700;font-size:15px;">Login to CallMatrix</a>
      <p style="font-size:12px;color:#9ca3af;margin-top:8px;">{login_url}</p>
    </div>
    <div style="background:#f9fafb;border-radius:8px;padding:16px 20px;margin-bottom:16px;">
      <h3 style="font-size:13px;font-weight:700;color:#111827;margin:0 0 12px;">How to get started:</h3>
      <ol style="margin:0;padding-left:20px;color:#374151;font-size:13px;line-height:2;">
        <li>Click the login button above</li>
        <li>Enter your email and password</li>
        <li>Change your password after first login</li>
        <li>Your dashboard will reflect your role as <strong>{role_name}</strong></li>
        <li>Use your <strong>exact registered name</strong> when making calls so your calls are tracked correctly</li>
      </ol>
    </div>
    <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
      <p style="font-size:13px;color:#92400e;margin:0;"><strong>Important:</strong> Your name in the system is <strong>"{name}"</strong>. Ensure it appears exactly the same in the calling platform.</p>
    </div>
    <div style="margin-top:24px;padding-top:20px;border-top:1px solid #e5e7eb;">
      <p style="font-size:13px;color:#374151;margin:0;">If you have any issues, contact your administrator.</p>
    </div>
  </div>
  <p style="text-align:center;font-size:11px;color:#9ca3af;margin-top:16px;">This is an automated message from Sales Intelligence:CallMatrix · {company}</p>
</div>
</body></html>"""
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"Welcome to CallMatrix - Your Account is Ready | {company}"
        msg["From"] = f"{from_name} <{smtp_user}>"
        msg["To"] = email
        msg.attach(MIMEText(html, "html"))
        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, [email], msg.as_string())
        print(f"Welcome email sent to {email}")
    except Exception as e:
        print(f"Welcome email error: {e}")

@router.post("", status_code=201)
async def create_user(request: Request, body: UserCreate, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    require_user_admin(_user)
    if body.group_ids is not None:
        require_group_admin(_user)
    # Check duplicate name
    existing_name = await pool.fetchval("SELECT id FROM users WHERE LOWER(name) = LOWER($1)", body.name)
    if existing_name:
        raise HTTPException(status_code=409, detail=f"User with name '{body.name}' already exists")
    try:
        pw_hash = auth.hash_password(body.password if body.password else "LearningShala@123")
        async with pool.acquire() as conn:
            async with conn.transaction():
                row = await conn.fetchrow("""
                    INSERT INTO users (name, email, role_id, team_id, agent_number, password_hash, reporting_to)
                    VALUES ($1, $2, $3, $4, $5, $6, $7)
                    RETURNING id, name, email, role_id, team_id, agent_number, is_active, created_at, reporting_to
                """, body.name, body.email, body.role_id, body.team_id, body.agent_number, pw_hash, body.reporting_to)
                await set_user_groups(conn, row["id"], body.group_ids)

        # Fetch role name for email
        role_row = await pool.fetchrow("SELECT name FROM roles WHERE id = $1", body.role_id)
        role_name = role_row["name"] if role_row else "User"
        plain_password = body.password if body.password else "LearningShala@123"

        # Send welcome email (non-blocking)
        import asyncio
        login_url = str(request.base_url).rstrip("/").replace(":8001", ":3001")
        asyncio.get_event_loop().run_in_executor(
            None, send_welcome_email,
            body.name, body.email, plain_password, role_name, login_url
        )

        return dict(row)
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=409, detail="Email already exists")

@router.put("/{user_id}")
async def update_user(user_id: int, body: UserUpdate, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    require_user_admin(_user)
    if body.group_ids is not None:
        require_group_admin(_user)
    existing = await pool.fetchrow("SELECT * FROM users WHERE id = $1", user_id)
    if not existing:
        raise HTTPException(status_code=404, detail="User not found")
    pw_hash = auth.hash_password(body.password) if hasattr(body, "password") and body.password else None
    fields_set = body.model_fields_set if hasattr(body, "model_fields_set") else body.__fields_set__
    async with pool.acquire() as conn:
        async with conn.transaction():
            row = await conn.fetchrow("""
                UPDATE users SET
                    name          = COALESCE($1, name),
                    email         = COALESCE($2, email),
                    role_id       = COALESCE($3, role_id),
                    team_id       = CASE WHEN $11::boolean THEN $4::int ELSE team_id END,
                    agent_number  = COALESCE($5, agent_number),
                    is_active     = COALESCE($6, is_active),
                    password_hash = CASE WHEN $8::text IS NOT NULL THEN $8::text ELSE password_hash END,
                    reporting_to  = CASE WHEN $10::boolean THEN $9::int ELSE reporting_to END
                WHERE id = $7
                RETURNING id, name, email, role_id, team_id, agent_number, is_active, reporting_to
            """, body.name, body.email, body.role_id, body.team_id, body.agent_number, body.is_active,
                user_id, pw_hash, body.reporting_to, "reporting_to" in fields_set, "team_id" in fields_set)
            if not row:
                raise HTTPException(status_code=404, detail="User not found")
            await set_user_groups(conn, user_id, body.group_ids)
    return dict(row)

@router.delete("/{user_id}", status_code=204)
async def delete_user(user_id: int, pool: asyncpg.Pool = Depends(get_pool), _user: dict = Depends(auth.get_current_user)):
    require_user_admin(_user)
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
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", False))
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
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", False))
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
    """, role_id, page, body.get("view", False), body.get("export", False), body.get("edit", False), body.get("view_phone", False))
    return {"status": "updated"}
