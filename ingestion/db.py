import logging
import psycopg2
import psycopg2.extras

log = logging.getLogger(__name__)

_UPSERT = """
    INSERT INTO calls (
        call_id, uuid, direction, status, disposition,
        start_time, end_time, call_duration, talk_time,
        agent_name, agent_number, client_number,
        lead_id, campaign_name, campaign_id, recording_url, raw, call_type, updated_at
    )
    VALUES %s
    ON CONFLICT (call_id) DO UPDATE SET
        status        = EXCLUDED.status,
        disposition   = EXCLUDED.disposition,
        end_time      = EXCLUDED.end_time,
        call_duration = EXCLUDED.call_duration,
        talk_time     = EXCLUDED.talk_time,
        campaign_name = EXCLUDED.campaign_name,
        recording_url = EXCLUDED.recording_url,
        raw           = EXCLUDED.raw,
        updated_at    = NOW()
"""

_TEMPLATE = "(%s,%s,%s,%s,%s, %s,%s,%s,%s, %s,%s,%s, %s,%s,%s,%s,%s,%s, NOW())"


def upsert(records: list[dict], dsn: str) -> None:
    # Deduplicate by call_id — keep last occurrence
    seen = {}
    for r in records:
        seen[r["call_id"]] = r
    unique = list(seen.values())

    if not unique:
        return

    rows = [_to_row(r) for r in unique]
    with psycopg2.connect(dsn) as conn:
        with conn.cursor() as cur:
            psycopg2.extras.execute_values(cur, _UPSERT, rows, template=_TEMPLATE)
        conn.commit()
    log.info("upserted %d records (%d dupes removed)", len(rows), len(records) - len(rows))


def _to_row(r: dict) -> tuple:
    return (
        r["call_id"],
        r["uuid"],
        r["direction"],
        r["status"],
        r["disposition"],
        r["start_time"],
        r["end_time"],
        r["call_duration"],
        r["talk_time"],
        r["agent_name"],
        r["agent_number"],
        r["client_number"],
        r["lead_id"],
        r["campaign_name"],
        r["campaign_id"],
        r["recording_url"],
        psycopg2.extras.Json(r["raw"]),
        r.get("call_type", "Outbound"),
    )