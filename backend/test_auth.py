"""
End-to-end Firebase auth test.

Tests that the backend correctly:
  - Rejects requests with no token (401)
  - Rejects requests with an invalid token (401)
  - Accepts requests with a valid Firebase ID token (200)

Prerequisites:
  1. Firebase project created with Email/Password auth enabled
  2. Test user created in Firebase Console
  3. firebase-credentials.json in the project root
  4. Backend running with SKIP_AUTH=false

Usage:
  FIREBASE_WEB_API_KEY=AIzaSy... \\
  TEST_USER_EMAIL=admin@callyser.com \\
  TEST_USER_PASSWORD=yourpassword \\
  python test_auth.py
"""

import os
import sys

import httpx

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000")
FIREBASE_WEB_API_KEY = os.environ.get("FIREBASE_WEB_API_KEY", "")
TEST_USER_EMAIL = os.environ.get("TEST_USER_EMAIL", "")
TEST_USER_PASSWORD = os.environ.get("TEST_USER_PASSWORD", "")

_FIREBASE_SIGNIN_URL = (
    "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key={key}"
)


def _ok(msg: str) -> None:
    print(f"  ✓  {msg}")


def _fail(msg: str) -> None:
    print(f"  ✗  {msg}")
    sys.exit(1)


def _header(step: int, title: str) -> None:
    print(f"\nStep {step}: {title}")
    print("-" * 45)


def _check_env() -> None:
    missing = [
        k for k in ("FIREBASE_WEB_API_KEY", "TEST_USER_EMAIL", "TEST_USER_PASSWORD")
        if not os.environ.get(k)
    ]
    if missing:
        for key in missing:
            print(f"  ✗  {key} is not set")
        sys.exit(1)


# ---------------------------------------------------------------------------

def test_health() -> None:
    _header(1, "Backend health check")
    try:
        resp = httpx.get(f"{BACKEND_URL}/health", timeout=5)
    except httpx.ConnectError:
        _fail(f"Cannot reach backend at {BACKEND_URL} — is it running?")
    if resp.status_code == 200:
        _ok(f"Backend is up at {BACKEND_URL}")
    else:
        _fail(f"Unexpected response: {resp.status_code}")


def test_no_token() -> None:
    _header(2, "Request with no token → expect 401")
    resp = httpx.get(f"{BACKEND_URL}/dashboard/summary")
    if resp.status_code == 401:
        _ok("Got 401 — unauthenticated requests blocked correctly")
    elif resp.status_code == 200:
        _fail("Got 200 — backend is still running with SKIP_AUTH=true. Set SKIP_AUTH=false and rebuild.")
    else:
        _fail(f"Unexpected status: {resp.status_code} — {resp.text}")


def test_invalid_token() -> None:
    _header(3, "Request with a fake token → expect 401")
    resp = httpx.get(
        f"{BACKEND_URL}/dashboard/summary",
        headers={"Authorization": "Bearer this.is.not.a.real.token"},
    )
    if resp.status_code == 401:
        _ok("Got 401 — forged token correctly rejected")
    else:
        _fail(f"Unexpected status: {resp.status_code} — {resp.text}")


def get_firebase_token() -> str:
    _header(4, f"Firebase login as {TEST_USER_EMAIL}")
    resp = httpx.post(
        _FIREBASE_SIGNIN_URL.format(key=FIREBASE_WEB_API_KEY),
        json={
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD,
            "returnSecureToken": True,
        },
        timeout=10,
    )

    if resp.status_code != 200:
        _fail(f"Firebase sign-in failed ({resp.status_code}): {resp.text}")

    data = resp.json()
    if "error" in data:
        _fail(f"Firebase error: {data['error']['message']}")

    token = data.get("idToken", "")
    if not token:
        _fail("No idToken in Firebase response")

    _ok(f"Signed in — token starts with: {token[:30]}...")
    return token


def test_valid_token(token: str) -> None:
    _header(5, "Request with valid Firebase token → expect 200")
    resp = httpx.get(
        f"{BACKEND_URL}/dashboard/summary",
        headers={"Authorization": f"Bearer {token}"},
    )
    if resp.status_code == 200:
        data = resp.json()
        _ok(f"Got 200 — auth working. total_calls={data.get('total_calls')}, active_agents={data.get('active_agents')}")
    else:
        _fail(f"Unexpected status: {resp.status_code} — {resp.text}")


def test_all_endpoints(token: str) -> None:
    _header(6, "All endpoints accessible with valid token")
    headers = {"Authorization": f"Bearer {token}"}
    endpoints = [
        "/dashboard/summary",
        "/dashboard/comparison",
        "/dashboard/daily-activity",
        "/dashboard/top-performers",
        "/employees",
        "/calls",
        "/leads",
        "/teams",
        "/settings/targets",
        "/settings/blacklist",
    ]
    for path in endpoints:
        resp = httpx.get(f"{BACKEND_URL}{path}", headers=headers)
        if resp.status_code == 200:
            _ok(f"{path}")
        else:
            _fail(f"{path} → {resp.status_code}: {resp.text}")


# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("\nCallyser — Firebase Auth End-to-End Test")
    print("=" * 45)

    _check_env()

    test_health()
    test_no_token()
    test_invalid_token()
    token = get_firebase_token()
    test_valid_token(token)
    test_all_endpoints(token)

    print("\n" + "=" * 45)
    print("  All auth tests passed ✓")
    print("=" * 45 + "\n")
