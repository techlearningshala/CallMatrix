import asyncpg
import secrets
import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from deps import get_pool
from email_service import send_email
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

router = APIRouter()
log = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")

class ForgotRequest(BaseModel):
    email: str

class ResetRequest(BaseModel):
    token: str
    new_password: str

@router.post("/forgot-password")
async def forgot_password(body: ForgotRequest, pool: asyncpg.Pool = Depends(get_pool)):
    user = await pool.fetchrow(
        "SELECT id, name, email FROM users WHERE LOWER(email) = LOWER($1) AND is_active = true",
        body.email
    )
    if not user:
        # Don't reveal if email exists
        return {"message": "If this email exists, a reset link has been sent."}

    # Generate token
    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(IST) + timedelta(hours=1)

    await pool.execute("""
        INSERT INTO password_reset_tokens (user_id, token, expires_at)
        VALUES ($1, $2, $3)
        ON CONFLICT DO NOTHING
    """, user["id"], token, expires_at)

    # Send email
    reset_url = f"http://72.61.251.36:3001/reset-password?token={token}"
    html = f"""
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Inter,Arial,sans-serif;">
  <div style="max-width:500px;margin:40px auto;padding:20px;">
    <div style="background:linear-gradient(135deg,#1E293B,#0F172A);padding:24px;border-radius:12px 12px 0 0;text-align:center;">
      <h1 style="color:white;margin:0;font-size:20px;">🔐 Password Reset</h1>
    </div>
    <div style="background:white;padding:28px;border-radius:0 0 12px 12px;">
      <p style="color:#0F172A;font-size:14px;">Hi <strong>{user['name']}</strong>,</p>
      <p style="color:#64748B;font-size:13px;">We received a request to reset your password for SalesIntelligence.</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="{reset_url}" style="background:#FF1493;color:white;padding:12px 32px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Reset Password</a>
      </div>
      <p style="color:#94A3B8;font-size:12px;">This link expires in <strong>1 hour</strong>. If you didn't request this, ignore this email.</p>
      <p style="color:#94A3B8;font-size:11px;margin-top:16px;">Or copy this link: <br/><span style="color:#3B82F6;">{reset_url}</span></p>
    </div>
    <p style="text-align:center;color:#94A3B8;font-size:11px;margin-top:12px;">SalesIntelligence · LearningShala</p>
  </div>
</body>
</html>"""

    await send_email(user["email"], "🔐 Reset Your Password — SalesIntelligence", html, user["name"])
    return {"message": "If this email exists, a reset link has been sent."}


@router.post("/reset-password")
async def reset_password(body: ResetRequest, pool: asyncpg.Pool = Depends(get_pool)):
    # Validate token
    record = await pool.fetchrow("""
        SELECT t.*, u.id as uid FROM password_reset_tokens t
        JOIN users u ON t.user_id = u.id
        WHERE t.token = $1 AND t.used = false AND t.expires_at > NOW()
    """, body.token)

    if not record:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link.")

    if len(body.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    # Hash new password
    import auth
    pw_hash = auth.hash_password(body.new_password)

    # Update password
    await pool.execute(
        "UPDATE users SET password_hash = $1 WHERE id = $2",
        pw_hash, record["uid"]
    )

    # Mark token as used
    await pool.execute(
        "UPDATE password_reset_tokens SET used = true WHERE token = $1",
        body.token
    )

    return {"message": "Password reset successfully. You can now login."}


@router.get("/verify-token")
async def verify_token(token: str, pool: asyncpg.Pool = Depends(get_pool)):
    record = await pool.fetchrow("""
        SELECT t.*, u.name, u.email FROM password_reset_tokens t
        JOIN users u ON t.user_id = u.id
        WHERE t.token = $1 AND t.used = false AND t.expires_at > NOW()
    """, token)
    if not record:
        raise HTTPException(status_code=400, detail="Invalid or expired reset link.")
    return {"valid": True, "name": record["name"], "email": record["email"]}
