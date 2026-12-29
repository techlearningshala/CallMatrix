from dotenv import load_dotenv
load_dotenv("/var/www/Utkarsh/CallMatrix/.env")

import argparse
import logging
import os
import sys
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import callyzer_client
import callyzer_transform
import callyzer_db

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    stream=sys.stdout,
)
log = logging.getLogger(__name__)

_IST         = ZoneInfo("Asia/Kolkata")
BASE_URL     = os.getenv("CALLYZER_BASE_URL", "https://api1.callyzer.co/api/v2.1")
TOKEN        = os.getenv("CALLYZER_API_TOKEN", "")
DATABASE_URL = os.getenv("DATABASE_URL", "")
CHUNK_HOURS  = 6


def fetch_chunk(from_dt: datetime, to_dt: datetime) -> int:
    records = callyzer_client.fetch_records(
        token=TOKEN, base_url=BASE_URL,
        page_limit=100, from_dt=from_dt, to_dt=to_dt,
    )
    if not records:
        return 0
    rows = [callyzer_transform.transform(r) for r in records]
    callyzer_db.upsert(rows, DATABASE_URL)
    return len(rows)


def fetch_day(day: date) -> int:
    day_start  = datetime(day.year, day.month, day.day, 0, 0, 0, tzinfo=_IST)
    day_end    = datetime(day.year, day.month, day.day, 23, 59, 59, tzinfo=_IST)
    chunk_from = day_start
    total = 0

    while chunk_from < day_end:
        chunk_to = min(chunk_from + timedelta(hours=CHUNK_HOURS) - timedelta(seconds=1), day_end)
        count = fetch_chunk(chunk_from, chunk_to)
        total += count
        log.info("  chunk %s -> %s: %d records",
                 chunk_from.strftime("%H:%M"), chunk_to.strftime("%H:%M"), count)
        chunk_from += timedelta(hours=CHUNK_HOURS)

    log.info("day=%s total=%d", day, total)
    return total


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--from", dest="from_date", required=True)
    parser.add_argument("--to",   dest="to_date",   required=True)
    args = parser.parse_args()

    if not TOKEN:
        log.error("CALLYZER_API_TOKEN not set in .env")
        sys.exit(1)

    from_d = date.fromisoformat(args.from_date)
    to_d   = date.fromisoformat(args.to_date)

    log.info("=== Callyzer backfill: %s -> %s ===", from_d, to_d)
    grand_total = 0
    current = from_d
    while current <= to_d:
        log.info("=== backfilling %s ===", current)
        grand_total += fetch_day(current)
        current += timedelta(days=1)

    log.info("=== backfill complete — total=%d ===", grand_total)


if __name__ == "__main__":
    main()