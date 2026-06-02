"""
SuperLeap CRM sync script
Fetches leads from SuperLeap API and upserts into crm_contacts table
Run: python superleap_sync.py
Env vars: SUPERLEAP_API_TOKEN, SUPERLEAP_API_URL, DATABASE_URL
"""
import os
import asyncio
import asyncpg
import aiohttp
import logging
from datetime import datetime, timezone

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("superleap_sync")

SUPERLEAP_TOKEN = os.getenv("SUPERLEAP_API_TOKEN", "")
SUPERLEAP_URL = os.getenv("SUPERLEAP_API_URL", "https://app.superleap.com/api/v1/org/objects/lead/filter")
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://callyser:callyser@localhost:5433/callyser")
PAGE_SIZE = 100
MAX_RETRIES = 3
RETRY_DELAY = 5  # seconds


def normalize_phone(phone: str) -> str:
    """Normalize phone to +91XXXXXXXXXX format (matching our calls DB)."""
    if not phone:
        return ""
    # Remove dashes, spaces, dots, brackets
    p = phone.replace("-", "").replace(" ", "").replace(".", "").replace("(", "").replace(")", "")
    # Ensure starts with +
    if not p.startswith("+"):
        p = "+" + p
    return p


async def fetch_page(session: aiohttp.ClientSession, page: int, retries: int = 0) -> dict:
    """Fetch a page of leads from SuperLeap with retry logic."""
    payload = {
        "query": {
            "fields": ["created_at", "email", "name", "owner.name", "phone"],
            "filters": {"and": []},
            "pagination": {"page": page, "page_size": PAGE_SIZE}
        }
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {SUPERLEAP_TOKEN}"
    }
    try:
        async with session.post(SUPERLEAP_URL, json=payload, headers=headers, timeout=aiohttp.ClientTimeout(total=30)) as resp:
            if resp.status == 401:
                log.error("Unauthorized - check SUPERLEAP_API_TOKEN")
                return {}
            if resp.status != 200:
                raise Exception(f"HTTP {resp.status}")
            data = await resp.json()
            return data
    except Exception as e:
        if retries < MAX_RETRIES:
            log.warning(f"Page {page} failed: {e}, retrying in {RETRY_DELAY}s...")
            await asyncio.sleep(RETRY_DELAY * (retries + 1))
            return await fetch_page(session, page, retries + 1)
        log.error(f"Page {page} failed after {MAX_RETRIES} retries: {e}")
        return {}


async def sync():
    if not SUPERLEAP_TOKEN:
        log.error("SUPERLEAP_API_TOKEN not set")
        return

    log.info("Starting SuperLeap sync...")
    pool = await asyncpg.create_pool(DATABASE_URL)
    
    total_upserted = 0
    page = 1

    async with aiohttp.ClientSession() as session:
        while True:
            log.info(f"Fetching page {page}...")
            data = await fetch_page(session, page)

            if not data.get("success"):
                log.error(f"API error: {data}")
                break

            records = data.get("data", {}).get("records", [])
            if not records:
                log.info("No more records")
                break

            # Upsert records
            async with pool.acquire() as conn:
                for r in records:
                    raw_phone = r.get("phone", "")
                    if not raw_phone:
                        continue

                    phone = normalize_phone(raw_phone)
                    name = r.get("name")
                    email = r.get("email")
                    owner_name = r.get("owner.name")
                    crm_id = r.get("id")
                    created_ms = r.get("created_at")
                    created_at = datetime.fromtimestamp(created_ms / 1000, tz=timezone.utc) if created_ms else None

                    phone_plain = phone.replace("+", "").replace("-", "")
                    await conn.execute("""
                        INSERT INTO crm_contacts (phone, phone_plain, name, email, owner_name, created_at_crm, crm_id, raw_data, last_synced_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
                        ON CONFLICT (phone) DO UPDATE SET
                            phone_plain = EXCLUDED.phone_plain,
                            name = EXCLUDED.name,
                            email = EXCLUDED.email,
                            owner_name = EXCLUDED.owner_name,
                            created_at_crm = EXCLUDED.created_at_crm,
                            crm_id = EXCLUDED.crm_id,
                            raw_data = EXCLUDED.raw_data,
                            last_synced_at = NOW()
                    """, phone, phone_plain, name, email, owner_name, created_at, crm_id, __import__("json").dumps(r))
                    total_upserted += 1

            log.info(f"Page {page}: {len(records)} records upserted")

            # Check if more pages - stop when fewer records than page size
            if len(records) < PAGE_SIZE:
                break

            page += 1
            await asyncio.sleep(0.5)  # rate limit

    await pool.close()
    log.info(f"Sync complete. Total upserted: {total_upserted}")


if __name__ == "__main__":
    asyncio.run(sync())
