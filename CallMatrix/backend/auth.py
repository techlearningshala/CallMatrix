import json
import logging
from typing import Optional

from fastapi import HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

log = logging.getLogger(__name__)

_bearer = HTTPBearer(auto_error=False)
_skip_auth = False


def configure(
    skip_auth: bool,
    credentials_path: Optional[str],
    credentials_json: Optional[str],
) -> None:
    global _skip_auth
    _skip_auth = skip_auth

    if skip_auth:
        log.warning("SKIP_AUTH=true — auth disabled. Do not use in production.")
        return

    if not credentials_path and not credentials_json:
        raise RuntimeError(
            "Firebase credentials required. Set either:\n"
            "  FIREBASE_CREDENTIALS_PATH  — path to service account JSON file\n"
            "  FIREBASE_CREDENTIALS_JSON  — raw JSON string (for K8s secrets)\n"
            "Or set SKIP_AUTH=true for local dev without Firebase."
        )

    import firebase_admin
    from firebase_admin import credentials

    if credentials_path:
        cred = credentials.Certificate(credentials_path)
        log.info("Firebase initialised from file: %s", credentials_path)
    else:
        cred = credentials.Certificate(json.loads(credentials_json))
        log.info("Firebase initialised from JSON env var")

    firebase_admin.initialize_app(cred)


async def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Security(_bearer),
) -> dict:
    if _skip_auth:
        return {"uid": "dev-user", "email": "dev@local"}

    if not creds:
        raise HTTPException(status_code=401, detail="Missing Authorization header")

    try:
        from firebase_admin import auth as fb_auth
        return fb_auth.verify_id_token(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
