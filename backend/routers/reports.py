import asyncpg
import auth
import logging
from fastapi import APIRouter, Depends, HTTPException
from deps import get_pool
from typing import Optional
from pydantic import BaseModel

router = APIRouter()
log = logging.getLogger(__name__)

class ReportCreate(BaseModel):
    name: str
    report_type: str = "daily_digest"
    frequency: str = "daily"
    schedule_time: str = "19:00"
    schedule_day: Optional[str] = None
    recipient_roles: list = []
    recipient_user_ids: list = []
    kpi_columns: list = ["calls", "connect_rate", "talk_time", "points"]
    is_active: bool = True
    external_emails: list = []

@router.get("")
async def list_reports(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    import json as _json
    rows = await pool.fetch("""
        SELECT r.*, u.name as created_by_name,
               (SELECT COUNT(*) FROM report_logs l WHERE l.report_id = r.id) as send_count,
               (SELECT sent_at FROM report_logs l WHERE l.report_id = r.id ORDER BY sent_at DESC LIMIT 1) as last_sent
        FROM scheduled_reports r
        LEFT JOIN users u ON r.created_by = u.id
        ORDER BY r.created_at DESC
    """)
    result = []
    for r in rows:
        d = dict(r)
        for field in ["recipient_roles", "recipient_user_ids", "kpi_columns", "external_emails"]:
            if isinstance(d.get(field), str):
                d[field] = _json.loads(d[field])
        result.append(d)
    return result

@router.post("", status_code=201)
async def create_report(
    body: ReportCreate,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    import json
    row = await pool.fetchrow("""
        INSERT INTO scheduled_reports 
        (name, report_type, frequency, schedule_time, schedule_day,
         recipient_roles, recipient_user_ids, kpi_columns, is_active, created_by, external_emails)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        RETURNING *
    """, body.name, body.report_type, body.frequency, body.schedule_time,
        body.schedule_day, json.dumps(body.recipient_roles),
        json.dumps(body.recipient_user_ids), json.dumps(body.kpi_columns),
        body.is_active, int(_user.get("sub", 0)), json.dumps(body.external_emails))
    return dict(row)

@router.put("/{report_id}")
async def update_report(
    report_id: int,
    body: ReportCreate,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    import json
    row = await pool.fetchrow("""
        UPDATE scheduled_reports SET
            name=$1, report_type=$2, frequency=$3, schedule_time=$4,
            schedule_day=$5, recipient_roles=$6, recipient_user_ids=$7,
            kpi_columns=$8, is_active=$9, updated_at=NOW(), external_emails=$11
        WHERE id=$10 RETURNING *
    """, body.name, body.report_type, body.frequency, body.schedule_time,
        body.schedule_day, json.dumps(body.recipient_roles),
        json.dumps(body.recipient_user_ids), json.dumps(body.kpi_columns),
        body.is_active, report_id, json.dumps(body.external_emails))
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    return dict(row)

@router.delete("/{report_id}", status_code=204)
async def delete_report(
    report_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await pool.execute("DELETE FROM scheduled_reports WHERE id=$1", report_id)

@router.patch("/{report_id}/toggle")
async def toggle_report(
    report_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    row = await pool.fetchrow("""
        UPDATE scheduled_reports SET is_active = NOT is_active, updated_at=NOW()
        WHERE id=$1 RETURNING id, is_active
    """, report_id)
    return dict(row)

@router.get("/{report_id}/logs")
async def get_report_logs(
    report_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    rows = await pool.fetch("""
        SELECT * FROM report_logs WHERE report_id=$1 ORDER BY sent_at DESC LIMIT 20
    """, report_id)
    return [dict(r) for r in rows]

@router.post("/{report_id}/send-now")
async def send_report_now(
    report_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Manually trigger a report send."""
    from report_runner import run_report
    try:
        result = await run_report(report_id, pool)
        return {"status": "sent", "recipients": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{report_id}/preview")
async def preview_report(
    report_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Generate preview HTML for a report."""
    from report_runner import run_report_preview
    try:
        html = await run_report_preview(report_id, pool)
        return {"html": html}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
