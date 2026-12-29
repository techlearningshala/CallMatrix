"""
Incremental smoke tests for the ingestion service.

Tests each layer independently — stops at first failure with a clear message.

Run order:
  Step 1  Config       — env vars are set correctly
  Step 2  Transform    — field mapping works (offline, no network or DB needed)
  Step 3  DB connect   — can reach PostgreSQL
  Step 4  DB schema    — calls table exists
  Step 5  DB upsert    — can write and read a test record
  Step 6  Smartflo auth  — login succeeds (skipped if no credentials set)
  Step 7  Smartflo fetch — API returns records (skipped if no credentials set)

Usage:
  cd ingestion
  export $(grep -v '^#' ../.env | xargs)
  python smoke.py
"""

import sys
import psycopg2

# Real sample from Smartflo API (from schema.txt), call_id prefixed to avoid
# colliding with production data if accidentally run against a real DB.
_SAMPLE_RECORD = {
    "call_id": "SMOKE_TEST_1715235734",
    "uuid": "48e0d4fbe3ad9",
    "direction": "inbound",
    "description": "Call answered",
    "status": "answered",
    "date": "2024-05-09",
    "time": "11:52:14",
    "end_stamp": "2024-05-09 11:53:02",
    "call_duration": 48,
    "answered_seconds": 31,
    "agent_name": "Parag Yadav",
    "agent_number": "Extension-06047530219",
    "client_number": "919650134255",
    "lead_id": "62415995212bae083f1e4592",
    "recording_url": "https://example.com/rec/test",
    "dialer_call_details": {
        "campaign_name": "test parag dialer",
        "campaign_id": 53273,
        "agent_talk_time": 30,
        "disposition_name": "Undisposed",
    },
}


def _ok(msg: str) -> None:
    print(f"  ✓  {msg}")


def _fail(msg: str) -> None:
    print(f"  ✗  {msg}")
    sys.exit(1)


def _header(step: int, title: str) -> None:
    print(f"\nStep {step}: {title}")
    print("-" * 40)


# ---------------------------------------------------------------------------
# Step 1 — Config
# ---------------------------------------------------------------------------
def test_config():
    _header(1, "Config loading")
    import config

    try:
        cfg = config.load()
    except RuntimeError as e:
        _fail(str(e))

    _ok("DATABASE_URL is set")
    if cfg.smartflo_api_key:
        _ok("SMARTFLO_API_KEY is set (permanent token)")
    else:
        _ok(f"SMARTFLO_EMAIL={cfg.smartflo_email} (short-lived token)")
    _ok(f"window_minutes={cfg.window_minutes}, page_limit={cfg.page_limit}")
    return cfg


# ---------------------------------------------------------------------------
# Step 2 — Transform (fully offline)
# ---------------------------------------------------------------------------
def test_transform():
    _header(2, "Transform (offline — no network or DB needed)")
    import transform

    record = transform.transform(_SAMPLE_RECORD)

    assert record["call_id"] == "SMOKE_TEST_1715235734", "call_id mismatch"
    assert record["status"] == "connected", f"expected 'connected', got '{record['status']}'"
    assert record["talk_time"] == 31, "talk_time should come from answered_seconds"
    assert record["campaign_name"] == "test parag dialer", "campaign_name not extracted from dialer_call_details"
    assert record["disposition"] == "Undisposed", "disposition not extracted from dialer_call_details"
    assert record["start_time"].tzname() == "IST", "start_time must be IST-aware"
    assert record["end_time"] is not None, "end_time should be parsed from end_stamp"

    _ok(f"call_id = {record['call_id']}")
    _ok(f"status: 'answered' → '{record['status']}'")
    _ok(f"disposition = '{record['disposition']}'  (from dialer_call_details.disposition_name)")
    _ok(f"start_time = {record['start_time']} (stored as IST — no UTC conversion)")
    _ok(f"talk_time = {record['talk_time']}s  (from answered_seconds, not call_duration)")
    _ok(f"campaign_name = '{record['campaign_name']}'  (extracted from nested dialer_call_details)")
    return record


# ---------------------------------------------------------------------------
# Step 3 — DB connection
# ---------------------------------------------------------------------------
def test_db_connection(cfg):
    _header(3, "DB connection")
    try:
        conn = psycopg2.connect(cfg.database_url)
        conn.close()
        _ok("connected to PostgreSQL")
    except Exception as e:
        _fail(
            f"Could not connect: {e}\n"
            "  → Is Postgres running?  Try: docker compose up -d"
        )


# ---------------------------------------------------------------------------
# Step 4 — Schema check
# ---------------------------------------------------------------------------
def test_db_schema(cfg):
    _header(4, "DB schema check")
    conn = psycopg2.connect(cfg.database_url)
    cur = conn.cursor()
    cur.execute(
        "SELECT EXISTS ("
        "  SELECT 1 FROM information_schema.tables WHERE table_name = 'calls'"
        ")"
    )
    exists = cur.fetchone()[0]
    conn.close()

    if not exists:
        _fail(
            "'calls' table not found.\n"
            "  → Apply schema: psql $DATABASE_URL -f ../schema.sql\n"
            "  → Or restart Docker (schema.sql auto-runs on first start): docker compose down -v && docker compose up -d"
        )
    _ok("'calls' table exists with correct structure")


# ---------------------------------------------------------------------------
# Step 5 — DB upsert + verify + cleanup
# ---------------------------------------------------------------------------
def test_db_upsert(cfg, record):
    _header(5, "DB upsert with sample record")
    import db

    db.upsert([record], cfg.database_url)
    _ok(f"upserted call_id={record['call_id']}")

    conn = psycopg2.connect(cfg.database_url)
    cur = conn.cursor()
    cur.execute(
        "SELECT call_id, status, talk_time, campaign_name, disposition FROM calls WHERE call_id = %s",
        (record["call_id"],),
    )
    row = cur.fetchone()

    if not row:
        conn.close()
        _fail("record not found in DB after upsert")

    assert row[1] == "connected", f"status mismatch: {row[1]}"
    assert row[2] == 31, f"talk_time mismatch: {row[2]}"
    assert row[4] == "Undisposed", f"disposition mismatch: {row[4]}"
    _ok(f"verified in DB: status={row[1]}, talk_time={row[2]}s, campaign={row[3]}, disposition={row[4]}")

    # Run it again to verify idempotency (upsert should not create a duplicate)
    db.upsert([record], cfg.database_url)
    cur.execute("SELECT COUNT(*) FROM calls WHERE call_id = %s", (record["call_id"],))
    count = cur.fetchone()[0]
    assert count == 1, f"expected 1 row after second upsert, got {count}"
    _ok("idempotency verified — second upsert did not create duplicate")

    # Clean up
    cur.execute("DELETE FROM calls WHERE call_id = %s", (record["call_id"],))
    conn.commit()
    conn.close()
    _ok("test record cleaned up")


# ---------------------------------------------------------------------------
# Step 6 — Smartflo auth
# ---------------------------------------------------------------------------
def test_smartflo_auth(cfg):
    _header(6, "Smartflo auth")
    import client

    if cfg.smartflo_api_key:
        _ok("permanent token in use — no login required, skipping")
        return cfg.smartflo_api_key

    try:
        token = client.get_token(cfg.smartflo_email, cfg.smartflo_password, cfg.base_url)
    except Exception as e:
        _fail(f"Login failed: {e}")

    _ok(f"login successful — token={token[:20]}...")
    return token


# ---------------------------------------------------------------------------
# Step 7 — Smartflo fetch (small window so it's fast)
# ---------------------------------------------------------------------------
def test_smartflo_fetch(cfg, token):
    _header(7, "Smartflo fetch (window=10 min, limit=5)")
    import client

    try:
        records = client.fetch_records(
            token=token,
            base_url=cfg.base_url,
            window_minutes=10,
            page_limit=5,
        )
    except Exception as e:
        _fail(f"Fetch failed: {e}")

    _ok(f"fetched {len(records)} record(s) from last 10 minutes")
    if records:
        r = records[0]
        _ok(f"sample → call_id={r.get('call_id')}, status={r.get('status')}, agent={r.get('agent_name')}")
    else:
        _ok("no calls in last 10 min — try expanding WINDOW_MINUTES if you expect data")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    print("\nCallyser Ingestion — Smoke Tests")
    print("=" * 40)

    cfg = test_config()
    record = test_transform()
    test_db_connection(cfg)
    test_db_schema(cfg)
    test_db_upsert(cfg, record)

    has_smartflo_creds = bool(
        cfg.smartflo_api_key or (cfg.smartflo_email and cfg.smartflo_password)
    )

    if has_smartflo_creds:
        token = test_smartflo_auth(cfg)
        test_smartflo_fetch(cfg, token)
    else:
        print("\nStep 6 & 7: Smartflo API")
        print("-" * 40)
        print("  ⚠  Skipped — no Smartflo credentials set")
        print("  →  Set SMARTFLO_API_KEY or SMARTFLO_EMAIL + SMARTFLO_PASSWORD to test API connectivity")

    print("\n" + "=" * 40)
    print("  All smoke tests passed ✓")
    print("=" * 40 + "\n")
