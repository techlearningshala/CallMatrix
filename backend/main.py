import logging
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import auth
import config
import db
from routers import calls, dashboard, employees, leads, settings, teams, users, login, reports, password_reset, missed_calls, audit, custom_groups
from report_runner import check_and_run_due_reports
import asyncio

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
    stream=sys.stdout,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    cfg = config.load()
    await db.init(cfg.database_url)
    auth.configure(cfg.skip_auth, cfg.firebase_credentials_path, cfg.firebase_credentials_json)
    yield
    await db.close()


app = FastAPI(title="Callyser API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router, prefix="/dashboard", tags=["Dashboard"])
app.include_router(employees.router, prefix="/employees", tags=["Employees"])
app.include_router(calls.router, prefix="/calls", tags=["Calls"])
app.include_router(leads.router, prefix="/leads", tags=["Leads"])
app.include_router(teams.router, prefix="/teams", tags=["Teams"])
app.include_router(settings.router, prefix="/settings", tags=["Settings"])
app.include_router(users.router, prefix="/users", tags=["Users"])
app.include_router(custom_groups.router, prefix="/custom-groups", tags=["Custom groups"])
app.include_router(login.router, tags=["Auth"])
app.include_router(reports.router, prefix="/reports", tags=["Reports"])
app.include_router(password_reset.router, prefix="/auth", tags=["Auth"])
app.include_router(missed_calls.router, prefix="/missed-calls", tags=["Missed Calls"])
app.include_router(audit.router)


@app.on_event("startup")
async def start_scheduler():
    async def scheduler_loop():
        while True:
            try:
                await check_and_run_due_reports(db.pool)
            except Exception as e:
                pass
            await asyncio.sleep(60)
    asyncio.create_task(scheduler_loop())

@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok"}
