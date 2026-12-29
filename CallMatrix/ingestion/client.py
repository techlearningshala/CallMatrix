import logging
import time
from datetime import datetime, timedelta
from typing import Optional
from zoneinfo import ZoneInfo

import httpx

log = logging.getLogger(__name__)

_IST = ZoneInfo("Asia/Kolkata")
_DATE_FMT = "%Y-%m-%d %H:%M:%S"
_MAX_RETRIES = 5
_RETRY_BACKOFF = [5, 15, 30, 60, 120]  # seconds between retries


def get_token(email: str, password: str, base_url: str) -> str:
    """Login with email/password and return a short-lived access token (1 hour)."""
    response = httpx.post(
        f"{base_url}/v1/auth/login",
        json={"email": email, "password": password},
        headers={"Accept": "application/json", "Content-Type": "application/json"},
        timeout=15,
    )
    response.raise_for_status()

    data = response.json()
    if not data.get("success"):
        raise RuntimeError(f"Smartflo login failed: {data.get('message')}")

    token = data.get("access_token")
    if not token:
        raise RuntimeError("Smartflo login response missing access_token")

    log.info("smartflo token acquired (expires_in=%ds)", data.get("expires_in", 3600))
    return token


def fetch_records(
    token: str,
    base_url: str,
    page_limit: int,
    window_minutes: Optional[int] = None,
    from_dt: Optional[datetime] = None,
    to_dt: Optional[datetime] = None,
) -> list:
    """Fetch all CDR records for a time window, paginating until exhausted.

    Pass either window_minutes (sliding window from now) or explicit from_dt/to_dt.
    """
    if from_dt is None or to_dt is None:
        to_dt = datetime.now(_IST)
        from_dt = to_dt - timedelta(minutes=window_minutes or 30)

    base_params = {
        "from_date": from_dt.strftime(_DATE_FMT),
        "to_date": to_dt.strftime(_DATE_FMT),
        "limit": page_limit,
    }

    log.info("fetching %s -> %s", base_params["from_date"], base_params["to_date"])

    records = []
    page = 1

    # Smartflo auth header: "Authorization: <token>" — no "Bearer" prefix
    with httpx.Client(
        headers={"Authorization": token, "Accept": "application/json"},
        timeout=120,
    ) as http:
        while True:
            for attempt in range(_MAX_RETRIES):
                try:
                    response = http.get(
                        f"{base_url}/v1/call/records",
                        params={**base_params, "page": page},
                    )
                    response.raise_for_status()
                    break
                except (httpx.ReadTimeout, httpx.ConnectTimeout) as exc:
                    if attempt == _MAX_RETRIES - 1:
                        raise
                    wait = _RETRY_BACKOFF[attempt]
                    log.warning("timeout on page=%d attempt=%d, retrying in %ds: %s", page, attempt + 1, wait, exc)
                    time.sleep(wait)

            data = response.json()
            batch = data.get("results", [])
            records.extend(batch)

            log.info("page=%d fetched=%d total=%d", page, len(batch), len(records))

            if len(batch) < page_limit:
                break

            page += 1

    return records
