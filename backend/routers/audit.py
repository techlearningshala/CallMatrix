from fastapi import APIRouter, Depends, Query, HTTPException
import smtplib
import os
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional
import asyncpg, json
from datetime import date
from datetime import date as date_type
from db import pool as get_pool
import auth

router = APIRouter(prefix="/audit", tags=["audit"])

SCORED_PARAMETERS = [
    {"id": "greeting",       "name": "Greeting & Self Introduction",             "max": 2},
    {"id": "branding",       "name": "Branding",                                 "max": 2},
    {"id": "engaging",       "name": "Kept the call engaging (Recalling)",        "max": 5},
    {"id": "etiquettes",     "name": "Call etiquettes, clarity & Pace of Speech", "max": 5},
    {"id": "probing",        "name": "Probing (Intent) + Profiling / Background", "max": 15},
    {"id": "rephrasing",     "name": "Rephrasing if Required",                    "max": 2},
    {"id": "accreditations", "name": "Accreditations & Ranking",                  "max": 10},
    {"id": "guidance",       "name": "Guidance provided regarding the Program",   "max": 10},
    {"id": "examination",    "name": "Examination Pattern",                       "max": 7},
    {"id": "assignment",     "name": "Assignment Assistance",                     "max": 2},
    {"id": "objection",      "name": "Objection Handling",                        "max": 10},
    {"id": "placements",     "name": "Placements",                                "max": 3},
    {"id": "registration",   "name": "Registration Process + Enrollment",         "max": 7},
    {"id": "referrals",      "name": "Referrals",                                 "max": 7},
    {"id": "followup",       "name": "Follow-Up / Call Back Commitment",           "max": 3},
    {"id": "urgency",        "name": "Urgency Creation",                           "max": 5},
    {"id": "closure",        "name": "Closure with Code Words",                   "max": 5},
]

CTQ_PARAMETERS = [
    {"id": "disposition",     "name": "Marked incorrect dispositions & lead status"},
    {"id": "fee_structure",   "name": "Fee Structure not pitched or Sem wise option pitched"},
    {"id": "wrong_assurance", "name": "Wrong Assurance Provided"},
    {"id": "wrong_info",      "name": "Wrong information provided"},
]

ZT_PARAMETERS = [
    {"id": "rude_tov",       "name": "Zero Tolerance Fatals (Rude TOV)"},
    {"id": "fake_admission", "name": "Fake/Unethical admissions (ZT Fatal)"},
]

MAX_SCORE = sum(p["max"] for p in SCORED_PARAMETERS)  # 99


async def _check_access(user: dict, pool: asyncpg.Pool):
    row = await pool.fetchrow(
        "SELECT can_view FROM role_permissions WHERE role_id = $1 AND page = 'quality_audit'",
        user["role_id"]
    )
    if not row or not row["can_view"]:
        raise HTTPException(status_code=403, detail="No access to quality audit")



def send_audit_email(agent_email: str, tl_email: str, data: dict):
    try:
        smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER", "")
        smtp_pass = os.getenv("SMTP_PASSWORD", "")
        from_name = os.getenv("SMTP_FROM_NAME", "Quality Audit Team")

        pct        = data.get("percentage", 0)
        zt_failed  = data.get("zt_failed", False)
        ctq_results_check = data.get("ctq_results", {})
        ctq_failed = any(v == "fail" for v in ctq_results_check.values())
        agent_name = data.get("agent_name", "Agent")
        auditor_name = data.get("auditor_name", "Auditor")
        audit_date = data.get("audit_date", "")
        interaction_date = data.get("interaction_date", "")
        feedback   = data.get("feedback_text", "")
        total      = data.get("total_score", 0)
        max_s      = data.get("max_score", 100)
        call_id    = data.get("call_id", "—")
        call_duration = data.get("call_duration", 0)
        audio_link = data.get("audio_link", "")
        sales_priority = data.get("sales_priority", "—")
        scores     = data.get("scores", {})
        ctq        = data.get("ctq_results", {})
        zt         = data.get("zt_results", {})

        score_color = "#EF4444" if zt_failed or ctq_failed or pct < 60 else "#F79009" if pct < 80 else "#12B76A"
        score_label = "ZT Fatal" if zt_failed else "CTQ Fail" if ctq_failed else "Needs Improvement" if pct < 60 else "Good" if pct < 80 else "Excellent"

        # Format duration
        dur_mins = int((call_duration or 0) // 60)
        dur_secs = int((call_duration or 0) % 60)
        dur_str  = f"{dur_mins:02d}:{dur_secs:02d}"

        # Format interaction date
        try:
            from datetime import datetime
            idate = datetime.fromisoformat(str(interaction_date)).strftime("%d/%m/%Y") if interaction_date else "—"
            adate = audit_date if audit_date else "—"
        except:
            idate = str(interaction_date)
            adate = str(audit_date)

        # Scored parameters
        scored_params = [
            {"id": "greeting",       "name": "Greeting & Self Introduction",             "max": 2},
            {"id": "branding",       "name": "Branding",                                 "max": 2},
            {"id": "engaging",       "name": "Kept the call engaging (Recalling)",        "max": 5},
            {"id": "etiquettes",     "name": "Call etiquettes, clarity & Pace of Speech", "max": 5},
            {"id": "probing",        "name": "Probing (Intent) + Profiling / Background", "max": 15},
            {"id": "rephrasing",     "name": "Rephrasing if Required",                    "max": 2},
            {"id": "accreditations", "name": "Accreditations & Ranking",                  "max": 10},
            {"id": "guidance",       "name": "Guidance provided regarding the Program",   "max": 10},
            {"id": "examination",    "name": "Examination Pattern",                       "max": 7},
            {"id": "assignment",     "name": "Assignment Assistance",                     "max": 2},
            {"id": "objection",      "name": "Objection Handling",                        "max": 10},
            {"id": "placements",     "name": "Placements",                                "max": 3},
            {"id": "registration",   "name": "Registration Process + Enrollment",         "max": 7},
            {"id": "referrals",      "name": "Referrals",                                 "max": 7},
            {"id": "followup",       "name": "Follow-Up / Call Back Commitment",           "max": 3},
            {"id": "urgency",        "name": "Urgency Creation",                           "max": 5},
            {"id": "closure",        "name": "Closure with Code Words",                   "max": 5},
        ]
        ctq_params = [
            {"id": "disposition",     "name": "Marked incorrect dispositions & lead status"},
            {"id": "fee_structure",   "name": "Fee Structure not pitched or Sem wise option pitched"},
            {"id": "wrong_assurance", "name": "Wrong Assurance Provided"},
            {"id": "wrong_info",      "name": "Wrong information provided"},
        ]
        zt_params = [
            {"id": "rude_tov",       "name": "Zero Tolerance Fatals (Rude TOV)"},
            {"id": "fake_admission", "name": "Fake/Unethical admissions (ZT Fatal)"},
        ]

        scores_rows = "".join([
            f"""<tr style="border-bottom:1px solid #f3f4f6;">
                <td style="padding:8px 12px;font-size:13px;color:#374151;">{p["name"]}</td>
                <td style="padding:8px 12px;font-size:13px;font-weight:700;color:{'#12B76A' if float(scores.get(p['id'],0) or 0) == p['max'] else '#EF4444' if float(scores.get(p['id'],0) or 0) == 0 else '#F79009'};text-align:right;">{scores.get(p['id'], 0) or 0}/ {p["max"]}</td>
            </tr>"""
            for p in scored_params
        ])

        ctq_rows = "".join([
            f"""<tr style="border-bottom:1px solid #f3f4f6;">
                <td style="padding:8px 12px;font-size:13px;color:#374151;">{p["name"]}</td>
                <td style="padding:8px 12px;font-size:13px;font-weight:700;color:{'#12B76A' if ctq.get(p['id'],'pass')=='pass' else '#EF4444'};text-align:right;">{'Pass' if ctq.get(p['id'],'pass')=='pass' else 'Fail'}</td>
            </tr>"""
            for p in ctq_params
        ])

        zt_rows = "".join([
            f"""<tr style="border-bottom:1px solid #f3f4f6;">
                <td style="padding:8px 12px;font-size:13px;color:#374151;">{p["name"]}</td>
                <td style="padding:8px 12px;font-size:13px;font-weight:700;color:{'#12B76A' if zt.get(p['id'],'pass')=='pass' else '#EF4444'};text-align:right;">{'Pass' if zt.get(p['id'],'pass')=='pass' else 'Fail'}</td>
            </tr>"""
            for p in zt_params
        ])

        feedback_html = ""
        if feedback:
            feedback_lines = [f"<li style='margin-bottom:6px;color:#374151;font-size:13px;'>{line.strip().lstrip('- ')}</li>" for line in feedback.split("\n") if line.strip()]
            feedback_html = f"""
            <div style="margin-top:24px;">
                <h3 style="font-size:14px;font-weight:700;color:#111827;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">📝 Areas of Improvement</h3>
                <ul style="margin:0;padding-left:20px;">{"".join(feedback_lines)}</ul>
            </div>"""

        audio_html = f'<a href="{audio_link}" style="color:#6366F1;text-decoration:none;">🔗 Play Recording</a>' if audio_link else "—"

        html = f"""<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:Arial,sans-serif;">
<div style="max-width:640px;margin:0 auto;padding:24px;">

  <!-- Header -->
  <div style="background:linear-gradient(135deg,#6366F1,#8B5CF6);border-radius:12px 12px 0 0;padding:28px 32px;">
    <p style="color:rgba(255,255,255,0.75);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px;">Quality Assurance · Audit Report</p>
    <h1 style="color:white;font-size:22px;font-weight:800;margin:0 0 4px;">Call Audit Response</h1>
    <p style="color:rgba(255,255,255,0.8);font-size:14px;margin:0;">{agent_name} &nbsp;·&nbsp; {idate}</p>
    <p style="color:rgba(255,255,255,0.65);font-size:12px;margin:6px 0 0;">Audited by: <strong style="color:white;">{auditor_name}</strong></p>
  </div>

  <!-- Body -->
  <div style="background:white;border-radius:0 0 12px 12px;padding:32px;border:1px solid #e5e7eb;border-top:none;">

    <p style="font-size:14px;color:#374151;margin:0 0 8px;">Dear <strong>{agent_name}</strong>,</p>
    <p style="font-size:14px;color:#6b7280;margin:0 0 24px;">I hope this email finds you well.<br>Kindly check the audit response for the call that we audited on <strong>{adate}</strong>. PFB the parameter wise form response:</p>

    <!-- Score Banner -->
    <div style="background:{score_color}15;border:2px solid {score_color}30;border-radius:10px;padding:20px;text-align:center;margin-bottom:28px;">
      <p style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:{score_color};margin:0 0 6px;">Overall Quality Score</p>
      <p style="font-size:48px;font-weight:800;color:{score_color};margin:0;line-height:1;">{"0% (ZT Fatal)" if zt_failed else "0% (CTQ Fail)" if ctq_failed else f"{pct}%"}</p>
      <p style="font-size:13px;color:{score_color};margin:6px 0 0;font-weight:600;">{score_label} &nbsp;·&nbsp; {total}/{max_s} points</p>
    </div>

    <!-- Call Information -->
    <h3 style="font-size:14px;font-weight:700;color:#111827;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">Call Information</h3>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;width:40%;">Interaction Date</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{idate}</td></tr>
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Audit Date</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{adate}</td></tr>
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Auditor</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{auditor_name}</td></tr>
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Lead Mobile</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{data.get("client_number") or "—"}</td></tr>
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Call Duration</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{dur_str}</td></tr>
      <tr style="border-bottom:1px solid #f3f4f6;"><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Sales Priority</td><td style="padding:8px 12px;font-size:13px;color:#111827;font-weight:600;">{sales_priority or "—"}</td></tr>
      <tr><td style="padding:8px 12px;font-size:13px;color:#6b7280;">Audio Link</td><td style="padding:8px 12px;font-size:13px;">{audio_html}</td></tr>
    </table>

    <!-- Parameter-wise Scores -->
    <h3 style="font-size:14px;font-weight:700;color:#111827;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">Parameter-wise Scores</h3>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      <tr style="background:#f9fafb;">
        <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;text-align:left;">Parameter</th>
        <th style="padding:8px 12px;font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;text-align:right;">Score</th>
      </tr>
      {scores_rows}
    </table>

    <!-- CTQ -->
    <h3 style="font-size:14px;font-weight:700;color:#111827;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #e5e7eb;">⚠️ Critical to Quality (CTQ)</h3>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      {ctq_rows}
    </table>

    <!-- ZT -->
    <h3 style="font-size:14px;font-weight:700;color:#EF4444;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #fee2e2;">🚨 Zero Tolerance Fatals</h3>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px;">
      {zt_rows}
    </table>

    {feedback_html}

    <!-- Footer -->
    <div style="margin-top:32px;padding-top:20px;border-top:1px solid #e5e7eb;">
      <p style="font-size:14px;color:#374151;margin:0 0 4px;">Regards,</p>
      <p style="font-size:14px;font-weight:700;color:#111827;margin:0;">{auditor_name}</p>
      <p style="font-size:12px;color:#6b7280;margin:4px 0 0;">Quality Audit Team</p>
    </div>
  </div>

  <p style="text-align:center;font-size:11px;color:#9ca3af;margin-top:16px;">This is an automated audit report from Sales Intelligence:CallMatrix · LearningShala</p>
</div>
</body></html>"""

        cc_emails = [e for e in data.get("cc_emails", []) if e and "@" in e and e not in [agent_email, tl_email]]
        recipients = [r for r in [agent_email, tl_email] if r and "@" in r]
        if not recipients:
            return

        all_recipients = recipients + cc_emails

        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"Quality Audit · {agent_name} · {pct}% {'(ZT Fatal)' if zt_failed else '(CTQ Fail)' if ctq_failed else score_label} · {idate}"
        msg["From"] = f"{auditor_name} via {from_name} <{smtp_user}>"
        msg["To"] = ", ".join(recipients)
        if cc_emails:
            msg["Cc"] = ", ".join(cc_emails)
        msg.attach(MIMEText(html, "html"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, all_recipients, msg.as_string())
        print(f"Audit email sent to {recipients}, CC: {cc_emails}")
    except Exception as e:
        print(f"Email send error: {e}")

def _calc_score(scores: dict, ctq: dict, zt: dict):
    zt_failed = any(v == "fail" for v in zt.values())
    ctq_failed = any(v == "fail" for v in ctq.values())
    if zt_failed or ctq_failed:
        return 0, MAX_SCORE, 0.0, zt_failed
    total = sum(float(scores.get(p["id"], 0) or 0) for p in SCORED_PARAMETERS)
    pct = round((total / MAX_SCORE) * 100, 2) if MAX_SCORE > 0 else 0
    return round(total, 2), MAX_SCORE, pct, False



GOOGLE_SHEETS_URL = "https://script.google.com/macros/s/AKfycbyuDz73KkWhdPRZxgJ_i7ndjmqLxt1_Dn3M7mXspdSOZxlXrs4DjvOGyCp2T1bn36ke/exec"

async def sync_to_sheets(data: dict):
    """Append audit row to Google Sheet via Apps Script Web App."""
    try:
        import aiohttp
        headers = {"Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (compatible; CallMatrix/1.0)"}
        async with aiohttp.ClientSession() as session:
            async with session.post(GOOGLE_SHEETS_URL, json=data, headers=headers, timeout=aiohttp.ClientTimeout(total=15)) as resp:
                text = await resp.text()
                print(f"Sheets sync status: {resp.status}, body: {text[:100]}")
    except Exception as e:
        print(f"Sheets sync error: {e}")


@router.get("/form-config")
async def get_form_config(_user: dict = Depends(auth.get_current_user)):
    return {
        "scored_parameters": SCORED_PARAMETERS,
        "ctq_parameters": CTQ_PARAMETERS,
        "zt_parameters": ZT_PARAMETERS,
        "max_score": MAX_SCORE,
        "sales_priority_options": ["Hot", "Warm", "Cold"],
    }


@router.post("/submit")
async def submit_audit(
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    scores  = body.get("scores", {})
    ctq     = body.get("ctq_results", {})
    zt      = body.get("zt_results", {})
    total, max_s, pct, zt_failed = _calc_score(scores, ctq, zt)

    row = await pool.fetchrow("""
        INSERT INTO audit_submissions (
            call_id, client_number, agent_name, agent_email, tl_email,
            auditor_id, auditor_name, interaction_date, audit_date,
            audio_link, sales_priority, call_duration,
            scores, ctq_results, zt_results,
            zt_failed, total_score, max_score, percentage, feedback_text
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
        RETURNING id, created_at
    """,
        body.get("call_id"), body.get("client_number"),
        body.get("agent_name"), body.get("agent_email"), body.get("tl_email"),
        int(_user["sub"]), _user["name"],
        date_type.fromisoformat(body["interaction_date"]) if body.get("interaction_date") else None, date.today(),
        body.get("audio_link"), body.get("sales_priority"), body.get("call_duration"),
        json.dumps(scores), json.dumps(ctq), json.dumps(zt),
        zt_failed, total, max_s, pct, body.get("feedback_text"),
    )
    # Send email to agent and TL
    import asyncio
    email_data = {
        "percentage": pct,
        "zt_failed": zt_failed,
        "total_score": total,
        "max_score": max_s,
        "agent_name": body.get("agent_name"),
        "auditor_name": _user["name"],
        "audit_date": str(date.today()),
        "audit_timestamp": __import__("datetime").datetime.now(__import__("zoneinfo").ZoneInfo("Asia/Kolkata")).strftime("%d/%m/%Y %H:%M:%S"),
        "interaction_date": body.get("interaction_date"),
        "sales_priority": body.get("sales_priority"),
        "feedback_text": body.get("feedback_text"),
        "call_id": body.get("call_id"),
        "call_duration": body.get("call_duration"),
        "audio_link": body.get("audio_link"),
        "scores": scores,
        "ctq_results": ctq,
        "zt_results": zt,
        "cc_emails": body.get("cc_emails", []) or [],
        "client_number": body.get("client_number", ""),
    }
    asyncio.get_event_loop().run_in_executor(
        None, send_audit_email,
        body.get("agent_email", ""),
        body.get("tl_email", ""),
        email_data
    )
    # Sync to Google Sheets (non-blocking)
    sheets_data = {
        "interaction_date": body.get("interaction_date", ""),
        "audit_date": str(date.today()),
        "audit_timestamp": __import__("datetime").datetime.now(__import__("zoneinfo").ZoneInfo("Asia/Kolkata")).strftime("%d/%m/%Y %H:%M:%S"),
        "auditor_name": _user["name"],
        "agent_name": body.get("agent_name", ""),
        "agent_email": body.get("agent_email", ""),
        "tl_email": body.get("tl_email", ""),
        "client_number": body.get("client_number", ""),
        "audio_link": body.get("audio_link", ""),
        "call_duration": body.get("call_duration", ""),
        "sales_priority": body.get("sales_priority", ""),
        "scores": scores,
        "ctq_results": ctq,
        "zt_results": zt,
        "feedback_text": body.get("feedback_text", ""),
        "percentage": pct,
        "zt_failed": zt_failed,
    }
    await sync_to_sheets(sheets_data)
    return {"id": row["id"], "percentage": pct, "zt_failed": zt_failed, "total_score": total}


@router.get("/submissions")
async def get_submissions(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    agent_name: Optional[str] = Query(default=None),
    auditor_id: Optional[int] = Query(default=None),
    client_number: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, le=200),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    filters, params = [], []

    # Agents see only their own audits (not Operations role_level=6)
    if _user.get("role_level", 5) == 5:
        filters.append(f"agent_name = ${len(params)+1}")
        params.append(_user["name"])

    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        from datetime import date as _date
        params.append(_date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        from datetime import date as _date
        params.append(_date.fromisoformat(to_date))
    if agent_name:
        filters.append(f"agent_name ILIKE ${len(params)+1}")
        params.append(f"%{agent_name}%")
    if auditor_id:
        filters.append(f"auditor_id = ${len(params)+1}")
        params.append(auditor_id)
    if client_number:
        filters.append(f"client_number ILIKE ${len(params)+1}")
        params.append(f"%{client_number}%")

    where  = ("WHERE " + " AND ".join(filters)) if filters else ""
    offset = (page - 1) * limit

    rows = await pool.fetch(f"""
        SELECT id, call_id, client_number, agent_name, agent_email,
               auditor_name, interaction_date, audit_date,
               audio_link, sales_priority, call_duration,
               total_score, max_score, percentage, zt_failed,
               feedback_text, created_at
        FROM audit_submissions {where}
        ORDER BY created_at DESC
        LIMIT {limit} OFFSET {offset}
    """, *params)

    total = await pool.fetchval(
        f"SELECT COUNT(*) FROM audit_submissions {where}", *params
    )
    return {"results": [dict(r) for r in rows], "total": total, "page": page}


@router.get("/submissions/{submission_id}")
async def get_submission(
    submission_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    row = await pool.fetchrow(
        "SELECT * FROM audit_submissions WHERE id = $1", submission_id
    )
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    return dict(row)


@router.get("/summary")
async def get_summary(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    agent_name: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    filters, params = [], []

    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        from datetime import date as _date
        params.append(_date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        from datetime import date as _date
        params.append(_date.fromisoformat(to_date))
    if agent_name:
        filters.append(f"agent_name ILIKE ${len(params)+1}")
        params.append(f"%{agent_name}%")

    where = ("WHERE " + " AND ".join(filters)) if filters else ""
    row = await pool.fetchrow(f"""
        SELECT
            COUNT(*)                                                    AS total_audits,
            ROUND(AVG(percentage), 1)                                   AS avg_score,
            COUNT(*) FILTER (WHERE zt_failed)                           AS zt_failures,
            COUNT(*) FILTER (WHERE percentage >= 80)                    AS excellent,
            COUNT(*) FILTER (WHERE percentage >= 60 AND percentage < 80) AS good,
            COUNT(*) FILTER (WHERE percentage < 60)                     AS needs_improvement
        FROM audit_submissions {where}
    """, *params)
    return dict(row)


@router.delete("/submissions/{submission_id}")
async def delete_submission(
    submission_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    # Check can_edit permission
    row = await pool.fetchrow(
        "SELECT can_edit FROM role_permissions WHERE role_id = $1 AND page = 'quality_audit'",
        int(_user.get("role_id", 0))
    )
    if not row or not row["can_edit"]:
        raise HTTPException(status_code=403, detail="No permission to delete audit")

    deleted = await pool.fetchval(
        "DELETE FROM audit_submissions WHERE id = $1 RETURNING id", submission_id
    )
    if not deleted:
        raise HTTPException(status_code=404, detail="Audit not found")
    return {"deleted": True, "id": submission_id}


@router.get("/agent-details")
async def get_agent_details(
    agent_name: str = Query(...),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get agent email and TL email by agent name for autofill."""
    row = await pool.fetchrow("""
        SELECT u.email, tl.email AS tl_email
        FROM users u
        LEFT JOIN users tl ON tl.id = u.reporting_to
        WHERE u.name = $1 AND u.is_active = true
        LIMIT 1
    """, agent_name)
    if not row:
        return {"email": "", "tl_email": ""}
    return {"email": row["email"] or "", "tl_email": row["tl_email"] or ""}


@router.get("/agent-report")
async def get_agent_report(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    filters, params = [], []

    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(to_date))

    where = ("WHERE " + " AND ".join(filters)) if filters else ""

    rows = await pool.fetch(f"""
        SELECT
            agent_name,
            COUNT(*)                                                      AS total_audits,
            ROUND(AVG(percentage), 1)                                     AS avg_score,
            ROUND(MIN(percentage), 1)                                     AS min_score,
            ROUND(MAX(percentage), 1)                                     AS max_score,
            COUNT(*) FILTER (WHERE percentage >= 80)                      AS excellent,
            COUNT(*) FILTER (WHERE percentage >= 60 AND percentage < 80)  AS good,
            COUNT(*) FILTER (WHERE percentage < 60 AND NOT zt_failed)     AS needs_improvement,
            COUNT(*) FILTER (WHERE zt_failed)                             AS zt_failures,
            MAX(audit_date)                                               AS last_audit
        FROM audit_submissions
        {where}
        GROUP BY agent_name
        ORDER BY avg_score DESC NULLS LAST
    """, *params)

    return [dict(r) for r in rows]


@router.put("/submissions/{submission_id}")
async def update_submission(
    submission_id: int,
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    # Check can_edit permission
    row = await pool.fetchrow(
        "SELECT can_edit FROM role_permissions WHERE role_id = $1 AND page = 'quality_audit'",
        int(_user.get("role_id", 0))
    )
    if not row or not row["can_edit"]:
        raise HTTPException(status_code=403, detail="No permission to edit audit")

    scores  = body.get("scores", {})
    ctq     = body.get("ctq_results", {})
    zt      = body.get("zt_results", {})
    total, max_s, pct, zt_failed = _calc_score(scores, ctq, zt)

    updated = await pool.fetchrow("""
        UPDATE audit_submissions SET
            agent_name = $1, agent_email = $2, tl_email = $3,
            interaction_date = $4, audio_link = $5, sales_priority = $6,
            call_duration = $7, scores = $8, ctq_results = $9, zt_results = $10,
            zt_failed = $11, total_score = $12, max_score = $13, percentage = $14,
            feedback_text = $15, updated_at = NOW()
        WHERE id = $16
        RETURNING id, percentage, zt_failed, total_score
    """,
        body.get("agent_name"), body.get("agent_email"), body.get("tl_email"),
        date.fromisoformat(body["interaction_date"]) if body.get("interaction_date") else None,
        body.get("audio_link"), body.get("sales_priority"), body.get("call_duration"),
        json.dumps(scores), json.dumps(ctq), json.dumps(zt),
        zt_failed, total, max_s, pct, body.get("feedback_text"),
        submission_id
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Audit not found")
    return dict(updated)


@router.get("/auditors")
async def get_auditors(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get list of all Operations/Auditor users for CC selection."""
    rows = await pool.fetch("""
        SELECT u.id, u.name, u.email
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE r.level = 6 AND u.is_active = true
        AND u.email IS NOT NULL AND u.email != ''
        ORDER BY u.name
    """)
    return [dict(r) for r in rows]


@router.get("/agent-trend")
async def get_agent_trend(
    agent_name: str = Query(...),
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    filters = ["agent_name = $1"]
    params = [agent_name]

    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(to_date))

    where = "WHERE " + " AND ".join(filters)

    rows = await pool.fetch(f"""
        SELECT 
            audit_date,
            ROUND(AVG(percentage), 1) AS avg_score,
            COUNT(*) AS total_audits,
            COUNT(*) FILTER (WHERE zt_failed) AS zt_failures
        FROM audit_submissions
        {where}
        GROUP BY audit_date
        ORDER BY audit_date ASC
    """, *params)

    return [dict(r) for r in rows]


@router.get("/agent-trend")
async def get_agent_trend(
    agent_name: str = Query(...),
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    await _check_access(_user, pool)
    filters = ["agent_name = $1"]
    params = [agent_name]

    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(to_date))

    where = "WHERE " + " AND ".join(filters)

    rows = await pool.fetch(f"""
        SELECT 
            audit_date,
            ROUND(AVG(percentage), 1) AS avg_score,
            COUNT(*) AS total_audits,
            COUNT(*) FILTER (WHERE zt_failed) AS zt_failures
        FROM audit_submissions
        {where}
        GROUP BY audit_date
        ORDER BY audit_date ASC
    """, *params)

    return [dict(r) for r in rows]


@router.get("/scores-by-agent")
async def get_scores_by_agent(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get avg audit score per agent for leaderboard display."""
    filters, params = [], []
    if from_date:
        filters.append(f"audit_date >= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(from_date))
    if to_date:
        filters.append(f"audit_date <= ${len(params)+1}")
        params.append(__import__("datetime").date.fromisoformat(to_date))

    where = ("WHERE " + " AND ".join(filters)) if filters else ""

    rows = await pool.fetch(f"""
        SELECT agent_name,
               ROUND(AVG(percentage), 1) AS avg_audit_score,
               COUNT(*) AS audit_count
        FROM audit_submissions
        {where}
        GROUP BY agent_name
    """, *params)

    return {r["agent_name"]: {"avg_audit_score": float(r["avg_audit_score"] or 0), "audit_count": r["audit_count"]} for r in rows}


@router.get("/audited-call-ids")
async def get_audited_call_ids(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get list of call_ids that have been audited."""
    conditions = ["call_id IS NOT NULL", "call_id != ''"]
    params = []
    if from_date:
        params.append(__import__("datetime").date.fromisoformat(from_date))
        conditions.append(f"audit_date >= ${len(params)}")
    if to_date:
        params.append(__import__("datetime").date.fromisoformat(to_date))
        conditions.append(f"audit_date <= ${len(params)}")
    where = "WHERE " + " AND ".join(conditions)
    rows = await pool.fetch(f"SELECT DISTINCT call_id FROM audit_submissions {where}", *params)
    return [r["call_id"] for r in rows]



# ============== CROSS AUDIT MODULE ==============

async def _check_cross_audit_access(user: dict, pool: asyncpg.Pool):
    row = await pool.fetchrow(
        "SELECT can_view FROM role_permissions WHERE role_id = $1 AND page = 'cross_audit'",
        int(user.get("role_id", 0))
    )
    if not row or not row["can_view"]:
        raise HTTPException(status_code=403, detail="No access to cross audit")


@router.get("/cross-audit/pending")
async def get_pending_cross_audits(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    agent_name: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """List completed audits available for cross-auditing (not yet cross-audited)."""
    await _check_cross_audit_access(_user, pool)
    filters, params = [], []
    if from_date:
        params.append(date.fromisoformat(from_date))
        filters.append(f"a.audit_date >= ${len(params)}")
    if to_date:
        params.append(date.fromisoformat(to_date))
        filters.append(f"a.audit_date <= ${len(params)}")
    if agent_name:
        params.append(f"%{agent_name}%")
        filters.append(f"a.agent_name ILIKE ${len(params)}")

    where = ("WHERE " + " AND ".join(filters)) if filters else ""

    rows = await pool.fetch(f"""
        SELECT a.id, a.agent_name, a.auditor_name, a.audit_date, a.percentage,
               a.zt_failed, a.sales_priority, a.client_number,
               (SELECT COUNT(*) FROM cross_audit_submissions c WHERE c.original_audit_id = a.id) AS cross_audit_count
        FROM audit_submissions a
        {where}
        ORDER BY a.audit_date DESC, a.id DESC
        LIMIT 200
    """, *params)
    return [dict(r) for r in rows]


@router.get("/cross-audit/{original_id}/detail")
async def get_cross_audit_detail(
    original_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get original audit details for side-by-side cross-audit review."""
    await _check_cross_audit_access(_user, pool)
    row = await pool.fetchrow("SELECT * FROM audit_submissions WHERE id = $1", original_id)
    if not row:
        raise HTTPException(status_code=404, detail="Original audit not found")
    return dict(row)




def send_cross_audit_email(original_auditor_email: str, data: dict):
    """Notify original auditor about a cross-audit review of their work."""
    try:
        import smtplib, os
        from email.mime.multipart import MIMEMultipart
        from email.mime.text import MIMEText

        smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
        smtp_port = int(os.getenv("SMTP_PORT", "587"))
        smtp_user = os.getenv("SMTP_USER", "")
        smtp_pass = os.getenv("SMTP_PASSWORD", "")
        from_name = os.getenv("SMTP_FROM_NAME", "Quality Audit Team")

        if not original_auditor_email or "@" not in original_auditor_email:
            print(f"Cross-audit email skipped: no valid email for original auditor")
            return

        dev = data.get("overall_deviation", 0)
        dev_color = "#EF4444" if dev > 20 else "#F79009" if dev > 10 else "#12B76A"
        dev_label = "High Deviation" if dev > 20 else "Moderate Deviation" if dev > 10 else "Consistent"

        html = f"""<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:Arial,sans-serif;">
<div style="max-width:600px;margin:0 auto;padding:24px;">
  <div style="background:linear-gradient(135deg,#6366F1,#8B5CF6);border-radius:12px 12px 0 0;padding:28px 32px;">
    <p style="color:rgba(255,255,255,0.75);font-size:12px;font-weight:600;text-transform:uppercase;margin:0 0 6px;">Cross Audit Review</p>
    <h1 style="color:white;font-size:22px;font-weight:800;margin:0 0 4px;">Your Audit Has Been Cross-Reviewed</h1>
    <p style="color:rgba(255,255,255,0.8);font-size:14px;margin:0;">{data.get("agent_name","")} &middot; Cross-Auditor: {data.get("cross_auditor_name","")}</p>
  </div>
  <div style="background:white;border-radius:0 0 12px 12px;padding:32px;border:1px solid #e5e7eb;border-top:none;">
    <p style="font-size:14px;color:#374151;margin:0 0 24px;">A cross-audit review has been completed on one of your quality audit submissions. Please review the deviation below.</p>

    <div style="display:flex;gap:12px;margin-bottom:24px;">
      <div style="flex:1;background:#f9fafb;border-radius:10px;padding:16px;text-align:center;">
        <p style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;margin:0 0 6px;">Your Score</p>
        <p style="font-size:24px;font-weight:800;color:#111827;margin:0;">{data.get("original_percentage",0)}%</p>
      </div>
      <div style="flex:1;background:#f9fafb;border-radius:10px;padding:16px;text-align:center;">
        <p style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;margin:0 0 6px;">Cross-Audit Score</p>
        <p style="font-size:24px;font-weight:800;color:#111827;margin:0;">{data.get("cross_percentage",0)}%</p>
      </div>
    </div>

    <div style="background:{dev_color}15;border:2px solid {dev_color}30;border-radius:10px;padding:18px;text-align:center;margin-bottom:24px;">
      <p style="font-size:12px;font-weight:700;color:{dev_color};text-transform:uppercase;margin:0 0 6px;">Overall Deviation</p>
      <p style="font-size:32px;font-weight:800;color:{dev_color};margin:0;">{dev}%</p>
      <p style="font-size:12px;color:{dev_color};margin:6px 0 0;font-weight:600;">{dev_label}</p>
    </div>

    {f'<div style="background:#f9fafb;border-radius:8px;padding:16px 18px;margin-bottom:20px;"><p style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;margin:0 0 8px;">Reviewer Remarks</p><p style="font-size:13px;color:#111827;line-height:1.6;margin:0;">{data.get("remarks","")}</p></div>' if data.get("remarks") else ""}

    <p style="font-size:13px;color:#6b7280;margin:0;">This review helps maintain consistency across the Quality Audit team. If you have questions about this deviation, reach out to your Cross-Audit reviewer or Super Admin.</p>
  </div>
  <p style="text-align:center;font-size:11px;color:#9ca3af;margin-top:16px;">This is an automated message from Sales Intelligence:CallMatrix &middot; LearningShala</p>
</div>
</body></html>"""

        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"Cross-Audit Review · {data.get('agent_name','')} · {dev}% Deviation"
        msg["From"] = f"{data.get('cross_auditor_name','')} via {from_name} <{smtp_user}>"
        msg["To"] = original_auditor_email
        msg.attach(MIMEText(html, "html"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.sendmail(smtp_user, [original_auditor_email], msg.as_string())
        print(f"Cross-audit email sent to {original_auditor_email}")
    except Exception as e:
        print(f"Cross-audit email error: {e}")

@router.post("/cross-audit/submit")
async def submit_cross_audit(
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Submit a cross-audit review with deviation calculation."""
    perm_row = await pool.fetchrow(
        "SELECT can_edit FROM role_permissions WHERE role_id = $1 AND page = 'cross_audit'",
        int(_user.get("role_id", 0))
    )
    if not perm_row or not perm_row["can_edit"]:
        raise HTTPException(status_code=403, detail="No edit access to cross audit")

    original_id = body.get("original_audit_id")
    original = await pool.fetchrow("SELECT * FROM audit_submissions WHERE id = $1", original_id)
    if not original:
        raise HTTPException(status_code=404, detail="Original audit not found")

    cross_scores = body.get("cross_scores", {})
    cross_ctq = body.get("cross_ctq_results", {})
    cross_zt = body.get("cross_zt_results", {})

    cross_total, cross_max, cross_pct, cross_zt_failed = _calc_score(cross_scores, cross_ctq, cross_zt)

    # Per-parameter deviation
    original_scores = original["scores"]
    if isinstance(original_scores, str):
        original_scores = json.loads(original_scores)
    deviation_per_param = {}
    for p in SCORED_PARAMETERS:
        pid = p["id"]
        orig_val = float(original_scores.get(pid, 0) or 0)
        cross_val = float(cross_scores.get(pid, 0) or 0)
        deviation_per_param[pid] = round(abs(orig_val - cross_val), 2)

    overall_deviation = round(abs(float(original["percentage"]) - cross_pct), 2)

    row = await pool.fetchrow("""
        INSERT INTO cross_audit_submissions (
            original_audit_id, cross_auditor_id, cross_auditor_name, original_auditor_name,
            agent_name, cross_scores, cross_ctq_results, cross_zt_results,
            cross_total_score, cross_percentage, cross_zt_failed,
            deviation_per_param, overall_deviation, remarks
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        RETURNING id, overall_deviation, cross_percentage
    """,
        original_id, int(_user["sub"]), _user["name"], original["auditor_name"],
        original["agent_name"], json.dumps(cross_scores), json.dumps(cross_ctq), json.dumps(cross_zt),
        cross_total, cross_pct, cross_zt_failed,
        json.dumps(deviation_per_param), overall_deviation, body.get("remarks", "")
    )

    # Notify the original auditor via email (non-blocking)
    auditor_row = await pool.fetchrow("SELECT email FROM users WHERE name = $1 LIMIT 1", original["auditor_name"])
    if auditor_row and auditor_row["email"]:
        import asyncio
        email_data = {
            "agent_name": original["agent_name"],
            "cross_auditor_name": _user["name"],
            "original_percentage": float(original["percentage"]),
            "cross_percentage": cross_pct,
            "overall_deviation": overall_deviation,
            "remarks": body.get("remarks", ""),
        }
        asyncio.get_event_loop().run_in_executor(None, send_cross_audit_email, auditor_row["email"], email_data)

    return dict(row)


@router.get("/cross-audit/my-reviews")
async def get_my_cross_audits(
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """List cross-audits done by the current cross-auditor."""
    await _check_cross_audit_access(_user, pool)
    rows = await pool.fetch("""
        SELECT c.*, a.agent_name AS orig_agent_name, a.audit_date AS orig_audit_date, a.percentage AS orig_percentage, a.zt_failed AS orig_zt_failed, a.percentage AS orig_percentage, a.zt_failed AS orig_zt_failed
        FROM cross_audit_submissions c
        LEFT JOIN audit_submissions a ON a.id = c.original_audit_id
        WHERE c.cross_auditor_id = $1
        ORDER BY c.created_at DESC
    """, int(_user["sub"]))
    return [dict(r) for r in rows]


@router.get("/cross-audit/deviation-report")
async def get_deviation_report(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Auditor deviation report - shows which auditors over/under-score consistently."""
    await _check_cross_audit_access(_user, pool)
    role_level = _user.get("role_level", 5)

    filters, params = [], []
    if from_date:
        params.append(date.fromisoformat(from_date))
        filters.append(f"c.created_at::date >= ${len(params)}")
    if to_date:
        params.append(date.fromisoformat(to_date))
        filters.append(f"c.created_at::date <= ${len(params)}")

    # Original auditors can only see their own deviation (view-only)
    if role_level not in (1, 7):  # not Super Admin, not Cross Auditor
        params.append(_user["name"])
        filters.append(f"c.original_auditor_name = ${len(params)}")

    where = ("WHERE " + " AND ".join(filters)) if filters else ""

    rows = await pool.fetch(f"""
        SELECT
            c.original_auditor_name AS auditor_name,
            COUNT(*) AS cross_audit_count,
            ROUND(AVG(c.overall_deviation), 2) AS avg_deviation,
            ROUND(AVG(a.percentage), 2) AS avg_original_score,
            ROUND(AVG(c.cross_percentage), 2) AS avg_cross_score,
            CASE
                WHEN AVG(a.percentage) > AVG(c.cross_percentage) THEN 'over-scoring'
                WHEN AVG(a.percentage) < AVG(c.cross_percentage) THEN 'under-scoring'
                ELSE 'consistent'
            END AS tendency
        FROM cross_audit_submissions c
        LEFT JOIN audit_submissions a ON a.id = c.original_audit_id
        {where}
        GROUP BY c.original_auditor_name
        ORDER BY avg_deviation DESC
    """, *params)
    return [dict(r) for r in rows]


@router.get("/cross-audit/{cross_id}/edit-detail")
async def get_cross_audit_edit_detail(
    cross_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Get cross-audit submission for editing, along with original audit."""
    await _check_cross_audit_access(_user, pool)
    cross = await pool.fetchrow("SELECT * FROM cross_audit_submissions WHERE id = $1", cross_id)
    if not cross:
        raise HTTPException(status_code=404, detail="Cross audit not found")
    original = await pool.fetchrow("SELECT * FROM audit_submissions WHERE id = $1", cross["original_audit_id"])
    result = dict(cross)
    result["original"] = dict(original) if original else None
    return result


@router.put("/cross-audit/{cross_id}")
async def update_cross_audit(
    cross_id: int,
    body: dict,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Update an existing cross-audit submission."""
    perm_row = await pool.fetchrow(
        "SELECT can_edit FROM role_permissions WHERE role_id = $1 AND page = 'cross_audit'",
        int(_user.get("role_id", 0))
    )
    if not perm_row or not perm_row["can_edit"]:
        raise HTTPException(status_code=403, detail="No edit access to cross audit")

    existing = await pool.fetchrow("SELECT * FROM cross_audit_submissions WHERE id = $1", cross_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Cross audit not found")

    original = await pool.fetchrow("SELECT * FROM audit_submissions WHERE id = $1", existing["original_audit_id"])

    cross_scores = body.get("cross_scores", {})
    cross_ctq = body.get("cross_ctq_results", {})
    cross_zt = body.get("cross_zt_results", {})

    cross_total, cross_max, cross_pct, cross_zt_failed = _calc_score(cross_scores, cross_ctq, cross_zt)

    original_scores = original["scores"]
    if isinstance(original_scores, str):
        original_scores = json.loads(original_scores)
    deviation_per_param = {}
    for p in SCORED_PARAMETERS:
        pid = p["id"]
        orig_val = float(original_scores.get(pid, 0) or 0)
        cross_val = float(cross_scores.get(pid, 0) or 0)
        deviation_per_param[pid] = round(abs(orig_val - cross_val), 2)

    overall_deviation = round(abs(float(original["percentage"]) - cross_pct), 2)

    row = await pool.fetchrow("""
        UPDATE cross_audit_submissions
        SET cross_scores=$1, cross_ctq_results=$2, cross_zt_results=$3,
            cross_total_score=$4, cross_percentage=$5, cross_zt_failed=$6,
            deviation_per_param=$7, overall_deviation=$8, remarks=$9, updated_at=NOW()
        WHERE id=$10
        RETURNING id, overall_deviation, cross_percentage
    """,
        json.dumps(cross_scores), json.dumps(cross_ctq), json.dumps(cross_zt),
        cross_total, cross_pct, cross_zt_failed,
        json.dumps(deviation_per_param), overall_deviation, body.get("remarks", ""), cross_id
    )
    return dict(row)


@router.delete("/cross-audit/{cross_id}")
async def delete_cross_audit(
    cross_id: int,
    pool: asyncpg.Pool = Depends(get_pool),
    _user: dict = Depends(auth.get_current_user),
):
    """Delete a cross-audit submission."""
    perm_row = await pool.fetchrow(
        "SELECT can_edit FROM role_permissions WHERE role_id = $1 AND page = 'cross_audit'",
        int(_user.get("role_id", 0))
    )
    if not perm_row or not perm_row["can_edit"]:
        raise HTTPException(status_code=403, detail="No edit access to cross audit")
    await pool.execute("DELETE FROM cross_audit_submissions WHERE id = $1", cross_id)
    return {"status": "deleted"}
