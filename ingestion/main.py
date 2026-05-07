from dotenv import load_dotenv
load_dotenv("/var/www/Utkarsh/CallMatrix/.env")


import logging
import sys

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


def main() -> None:
    cfg = config.load()

    # Resolve auth token — permanent key takes priority over login credentials
    if cfg.smartflo_api_key:
        token = cfg.smartflo_api_key
        log.info("using permanent api key")
    else:
        log.info("logging in to smartflo to acquire token")
        token = client.get_token(cfg.smartflo_email, cfg.smartflo_password, cfg.base_url)

    log.info("fetching records (window=%d min)", cfg.window_minutes)
    raw_records = client.fetch_records(
        token=token,
        base_url=cfg.base_url,
        page_limit=cfg.page_limit,
        window_minutes=cfg.window_minutes,
    )

    if not raw_records:
        log.info("no records in window, exiting")
        return

    log.info("transforming %d records", len(raw_records))
    records = [transform.transform(r) for r in raw_records]

    log.info("upserting to database")
    db.upsert(records, cfg.database_url)

    log.info("done")


if __name__ == "__main__":
    main()
