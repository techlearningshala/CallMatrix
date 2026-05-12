from datetime import datetime
from typing import Optional
from zoneinfo import ZoneInfo

_IST = ZoneInfo("Asia/Kolkata")

_STATUS_MAP = {
    "answered": "connected",
    "missed": "missed",
    "dropped": "missed",  # dropped from queue before agent answered — treat as missed
}


def transform(record: dict) -> dict:
    dialer = record.get("dialer_call_details") or {}

    return {
        "call_id": record["call_id"],
        "uuid": record.get("uuid"),
        "direction": record.get("direction"),
        "call_type": (
            "ClickToCall" if (record.get("call_hint") or "").lower() == "clicktocall"
            else "Dialer" if (record.get("call_hint") or "").lower() == "dialer"
            else "ClickToCall" if (record.get("service") or "").lower() == "clicktocall"
            else "Dialer" if (record.get("service") or "").lower() == "dialer"
            else "Inbound" if record.get("direction") == "inbound"
            else "Outbound"
        ),
        "status": (
            "connected" if record.get("status") == "answered"
            else "connected" if (record.get("answered_seconds", 0) or 0) > 0
            else _STATUS_MAP.get(record.get("status", ""), "other")
        ),
        "disposition": dialer.get("disposition_name"),
        "start_time": _parse_ist(record["date"], record["time"]),
        "end_time": _parse_end_stamp(record.get("end_stamp")),
        "call_duration": record.get("call_duration"),
        "talk_time": record.get("answered_seconds"),
        "agent_name": _clean_agent_name(record.get("agent_name")),
        "agent_number": record.get("agent_number"),
        "client_number": record.get("client_number"),
        "lead_id": record.get("lead_id"),
        "campaign_name": dialer.get("campaign_name"),
        "campaign_id": str(dialer["campaign_id"]) if dialer.get("campaign_id") else None,
        "recording_url": record.get("recording_url"),
        "raw": record,
    }


def _clean_agent_name(name: Optional[str]) -> Optional[str]:
    if not name:
        return name
    return name.removesuffix("-Extension")


def _parse_ist(date: str, time: str) -> datetime:
    naive = datetime.strptime(f"{date} {time}", "%Y-%m-%d %H:%M:%S")
    return naive.replace(tzinfo=_IST)


def _parse_end_stamp(end_stamp: Optional[str]) -> Optional[datetime]:
    if not end_stamp:
        return None
    naive = datetime.strptime(end_stamp, "%Y-%m-%d %H:%M:%S")
    return naive.replace(tzinfo=_IST)
