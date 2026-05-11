from dotenv import load_dotenv
load_dotenv("/var/www/Utkarsh/CallMatrix/.env")

import logging
import os
import sys
from datetime import datetime, timedelta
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

_IST           = ZoneInfo("Asia/Kolkata")
BASE_URL       = os.getenv("CALLYZER_BASE_URL", "https://api1.callyzer.co/api/v2.1")
TOKEN          = os.getenv("CALLYZER_API_TOKEN", "")
DATABASE_URL   = os.getenv("DATABASE_URL", "")
WINDOW_MINUTES = int(os.getenv("WINDOW_MINUTES", "30"))


def main():
    if not TOKEN:
        log.error("CALLYZER_API_TOKEN not set in .env")
        sys.exit(1)

    now     = datetime.now(_IST)
    to_dt   = now
    from_dt = now - timedelta(minutes=WINDOW_MINUTES)

    log.info("=== Callyzer live sync started ===")
    log.info("window: %s -> %s",
             from_dt.strftime("%Y-%m-%d %H:%M:%S"),
             to_dt.strftime("%Y-%m-%d %H:%M:%S"))

    try:
        records = callyzer_client.fetch_records(
            token=TOKEN, base_url=BASE_URL,
            page_limit=100, from_dt=from_dt, to_dt=to_dt,
        )
        if not records:
            log.info("no records in window, exiting")
            return

        log.info("transforming %d records", len(records))
        rows = [callyzer_transform.transform(r) for r in records]

        log.info("upserting to database")
        callyzer_db.upsert(rows, DATABASE_URL)
        log.info("=== done ===")

    except Exception as e:
        log.exception("callyzer sync failed: %s", e)
        sys.exit(1)


if __name__ == "__main__":
    main()