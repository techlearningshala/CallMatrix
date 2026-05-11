import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import auth
from deps import get_pool

router = APIRouter()

class LoginRequest(BaseModel):
    email: str
    password: str

@router.post("/login")
async def login(body: LoginRequest, pool: asyncpg.Pool = Depends(get_pool)):
    user = await pool.fetchrow("""
        SELECT u.id, u.name, u.email, u.password_hash, u.team_id, u.is_active,
               r.id as role_id, r.name as role_name, r.level as role_level
        FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE u.email = $1 AND u.is_active = true
    """, body.email)

    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user["password_hash"]:
        raise HTTPException(status_code=401, detail="Password not set. Contact admin.")

    if not auth.verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = auth.create_token(dict(user))
    return {
        "token": token,
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role_id": user["role_id"],
            "role_name": user["role_name"],
            "role_level": user["role_level"],
            "team_id": user["team_id"],
        }
    }

@router.get("/me")
async def me(user: dict = Depends(auth.get_current_user)):
    return user
