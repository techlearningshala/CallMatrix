import json
import logging
import psycopg2
import psycopg2.extras

log = logging.getLogger(__name__)

UPSERT_SQL = """
INSERT INTO callyzer_calls (
    call_id, direction, status, disposition,
    start_time, call_duration, talk_time,
    agent_name, agent_number, agent_code,
    client_name, client_number,
    lead_id, recording_url, note, raw, updated_at
) VALUES (
    %(call_id)s, %(direction)s, %(status)s, %(disposition)s,
    %(start_time)s, %(call_duration)s, %(talk_time)s,
    %(agent_name)s, %(agent_number)s, %(agent_code)s,
    %(client_name)s, %(client_number)s,
    %(lead_id)s, %(recording_url)s, %(note)s, %(raw)s, NOW()
)
ON CONFLICT (call_id) DO UPDATE SET
    status        = EXCLUDED.status,
    disposition   = EXCLUDED.disposition,
    call_duration = EXCLUDED.call_duration,
    talk_time     = EXCLUDED.talk_time,
    agent_name    = EXCLUDED.agent_name,
    recording_url = EXCLUDED.recording_url,
    note          = EXCLUDED.note,
    raw           = EXCLUDED.raw,
    updated_at    = NOW()
;
"""


def upsert(records: list, database_url: str) -> int:
    if not records:
        return 0
    for r in records:
        if isinstance(r.get("raw"), dict):
            r["raw"] = json.dumps(r["raw"])
    conn = psycopg2.connect(database_url)
    try:
        with conn:
            with conn.cursor() as cur:
                psycopg2.extras.execute_batch(cur, UPSERT_SQL, records, page_size=200)
        log.info("callyzer: upserted %d records", len(records))
        return len(records)
    finally:
        conn.close()