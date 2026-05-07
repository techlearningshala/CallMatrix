import logging
import time
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

import httpx

log = logging.getLogger(__name__)
_IST = ZoneInfo("Asia/Kolkata")
_MAX_RETRIES = 5
_RETRY_BACKOFF = [2, 5, 10, 30, 60]


def fetch_records(
    token: str,
    base_url: str,
    page_limit: int = 100,
    from_dt: Optional[datetime] = None,
    to_dt: Optional[datetime] = None,
) -> list:
    if from_dt is None or to_dt is None:
        raise ValueError("from_dt and to_dt are required")

    call_from = int(from_dt.astimezone(timezone.utc).timestamp())
    call_to   = int(to_dt.astimezone(timezone.utc).timestamp())

    log.info("callyzer: fetching %s -> %s (unix: %d -> %d)",
             from_dt.strftime("%Y-%m-%d %H:%M:%S"),
             to_dt.strftime("%Y-%m-%d %H:%M:%S"),
             call_from, call_to)

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type":  "application/json",
        "Accept":        "application/json",
    }

    records = []
    page = 1

    with httpx.Client(headers=headers, timeout=60) as http:
        while True:
            body = {
                "call_from": call_from,
                "call_to":   call_to,
                "page_no":   page,
                "page_size": page_limit,
            }

            for attempt in range(_MAX_RETRIES):
                try:
                    if page > 1 or attempt > 0:
                        time.sleep(2)

                    resp = http.post(
                        f"{base_url}/call-log/history",
                        json=body,
                    )

                    if resp.status_code == 429:
                        wait = _RETRY_BACKOFF[attempt]
                        log.warning("callyzer: rate limited, retrying in %ds", wait)
                        time.sleep(wait)
                        continue

                    if resp.status_code == 400:
                        log.error("callyzer: 400 bad request: %s", resp.text)
                        return records

                    resp.raise_for_status()
                    break

                except (httpx.ReadTimeout, httpx.ConnectTimeout) as exc:
                    if attempt == _MAX_RETRIES - 1:
                        raise
                    wait = _RETRY_BACKOFF[attempt]
                    log.warning("callyzer: timeout page=%d attempt=%d, retrying in %ds: %s",
                                page, attempt + 1, wait, exc)
                    time.sleep(wait)

            data = resp.json()

            if data.get("message") != "Success":
                log.error("callyzer: API error: %s", data.get("message"))
                break

            batch = data.get("result", [])
            total = data.get("total_records", 0)
            records.extend(batch)

            log.info("callyzer: page=%d fetched=%d total=%d/%d",
                     page, len(batch), len(records), total)

            if len(records) >= total or len(batch) < page_limit:
                break

            page += 1

    return records