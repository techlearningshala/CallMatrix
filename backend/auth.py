import logging
import os
from datetime import datetime, timedelta
from typing import Optional

import bcrypt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

log = logging.getLogger(__name__)

SECRET_KEY = os.getenv("JWT_SECRET", "callmatrix-secret-key-change-in-prod")
ALGORITHM  = "HS256"
TOKEN_TTL  = int(os.getenv("JWT_TTL_HOURS", "12"))

_bearer = HTTPBearer(auto_error=False)

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

def create_token(user: dict) -> str:
    payload = {
        "sub":      str(user["id"]),
        "email":    user["email"],
        "role_id":  user["role_id"],
        "role_level": user["role_level"],
        "team_id":  user.get("team_id"),
        "name":     user["name"],
        "exp":      datetime.utcnow() + timedelta(hours=TOKEN_TTL),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> dict:
    if not creds:
        raise HTTPException(status_code=401, detail="Missing Authorization header")
    try:
        payload = jwt.decode(creds.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

def configure(skip_auth: bool, credentials_path=None, credentials_json=None):
    if skip_auth:
        log.warning("SKIP_AUTH=true — running without auth")
