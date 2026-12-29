from dotenv import load_dotenv
load_dotenv("/var/www/Utkarsh/CallMatrix/.env")


"""
Historical backfill — fetches in 2-hour chunks to stay within Smartflo's
token TTL (1 hour) and avoid ReadTimeout on high-volume days.

Usage:
  python backfill.py --from 2026-04-26 --to 2026-05-02
"""
import argparse
import logging
import sys
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import config
import client
import transform
import db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger(__name__)

_IST = ZoneInfo("Asia/Kolkata")
_CHUNK_HOURS = 2  # keeps each fetch to ~100-500 records; avoids ReadTimeout


def fetch_chunk(token: str, cfg, from_dt: datetime, to_dt: datetime) -> int:
    raw = client.fetch_records(
        token=token,
        base_url=cfg.base_url,
        page_limit=cfg.page_limit,
        from_dt=from_dt,
        to_dt=to_dt,
    )
    if not raw:
        return 0
    records = [transform.transform(r) for r in raw]
    db.upsert(records, cfg.database_url)
    return len(records)


def fetch_day(token: str, cfg, day: date) -> int:
    day_start = datetime(day.year, day.month, day.day, 0, 0, 0, tzinfo=_IST)
    day_end = datetime(day.year, day.month, day.day, 23, 59, 59, tzinfo=_IST)

    chunk_from = day_start
    total = 0

    while chunk_from < day_end:
        chunk_to = min(chunk_from + timedelta(hours=_CHUNK_HOURS) - timedelta(seconds=1), day_end)
        count = fetch_chunk(token, cfg, chunk_from, chunk_to)
        total += count
        log.info("  chunk %s→%s: %d records", chunk_from.strftime("%H:%M"), chunk_to.strftime("%H:%M"), count)
        chunk_from += timedelta(hours=_CHUNK_HOURS)

    log.info("day=%s total=%d", day, total)
    return total


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--from", dest="from_date", required=True, help="Start date YYYY-MM-DD")
    parser.add_argument("--to", dest="to_date", required=True, help="End date YYYY-MM-DD (inclusive)")
    args = parser.parse_args()

    from_d = date.fromisoformat(args.from_date)
    to_d = date.fromisoformat(args.to_date)

    cfg = config.load()
    token = cfg.smartflo_api_key or client.get_token(cfg.smartflo_email, cfg.smartflo_password, cfg.base_url)

    grand_total = 0
    current = from_d
    while current <= to_d:
        log.info("=== backfilling %s ===", current)
        grand_total += fetch_day(token, cfg, current)
        current += timedelta(days=1)

    log.info("backfill complete — total upserted=%d", grand_total)


if __name__ == "__main__":
    main()
