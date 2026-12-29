import json
import logging
from datetime import datetime
from typing import Optional
from zoneinfo import ZoneInfo

log = logging.getLogger(__name__)
_IST = ZoneInfo("Asia/Kolkata")

_DIRECTION_MAP = {
    "outgoing": "outbound",
    "incoming": "inbound",
    "missed":   "inbound",
    "rejected": "inbound",
}


def _parse_ist(date_str: str, time_str: str) -> Optional[datetime]:
    try:
        # Try with seconds first
        combined = f"{date_str} {time_str}"
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
            try:
                naive = datetime.strptime(combined, fmt)
                return naive.replace(tzinfo=_IST)
            except ValueError:
                continue
        log.warning("callyzer: failed to parse datetime %s %s", date_str, time_str)
        return None
    except Exception as e:
        log.warning("callyzer: failed to parse datetime %s %s: %s", date_str, time_str, e)
        return None


def transform(record: dict) -> dict:
    call_type  = (record.get("call_type") or "").lower().strip()
    direction  = _DIRECTION_MAP.get(call_type, "other")
    duration   = record.get("duration", 0) or 0

    if call_type in ("missed", "rejected"):
        status = "missed"
    elif duration > 0:
        status = "connected"
    elif call_type in ("outgoing", "incoming"):
        status = "missed"
    else:
        status = "other"

    client_cc     = record.get("client_country_code", "")
    client_num    = record.get("client_number", "")
    client_number = f"{client_cc}{client_num}" if client_cc and not client_num.startswith(client_cc) else client_num

    emp_cc       = record.get("emp_country_code", "")
    emp_num      = record.get("emp_number", "")
    agent_number = f"{emp_cc}{emp_num}" if emp_cc and not emp_num.startswith(emp_cc) else emp_num

    start_time = _parse_ist(
        record.get("call_date", ""),
        record.get("call_time", ""),
    )

    return {
        "call_id":       record.get("id"),
        "direction":     direction,
        "status":        status,
        "disposition":   record.get("crm_status"),
        "start_time":    start_time,
        "call_duration": duration,
        "talk_time":     duration if status == "connected" else 0,
        "agent_name":    record.get("emp_name"),
        "agent_number":  agent_number,
        "agent_code":    record.get("emp_code"),
        "client_name":   record.get("client_name"),
        "client_number": client_number,
        "lead_id":       record.get("lead_id"),
        "recording_url": record.get("call_recording_url"),
        "note":          record.get("note"),
        "raw":           json.dumps(record),
    }