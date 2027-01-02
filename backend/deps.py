from datetime import date, datetime, timedelta, timezone
from typing import Optional
import re

import asyncpg
from fastapi import HTTPException, Query

import db

IST = timezone(timedelta(hours=5, minutes=30))


def get_pool() -> asyncpg.Pool:
    return db.pool()


class TimeWindow:
    """Optional daily call-start window in India time, with an exclusive end."""
    def __init__(
        self,
        from_time: Optional[str] = Query(default=None, description="Start time in IST (HH:MM)"),
        to_time: Optional[str] = Query(default=None, description="Exclusive end time in IST (HH:MM)"),
    ):
        if bool(from_time) != bool(to_time):
            raise HTTPException(status_code=422, detail="Provide both from_time and to_time")
        if from_time and to_time:
            pattern = r"(?:[01][0-9]|2[0-3]):[0-5][0-9]"
            if not re.fullmatch(pattern, from_time) or not re.fullmatch(pattern, to_time):
                raise HTTPException(status_code=422, detail="Times must use HH:MM")
            if from_time == to_time:
                raise HTTPException(status_code=422, detail="Start and end times must differ")
        self.from_time = from_time
        self.to_time = to_time

    def sql(self, column: str = "start_time") -> str:
        # Column names are internal constants. Times have been validated as HH:MM.
        if not self.from_time or not self.to_time:
            return ""
        local_time = f"({column} AT TIME ZONE 'Asia/Kolkata')::time"
        operator = "AND" if self.from_time < self.to_time else "OR"
        return f"AND ({local_time} >= '{self.from_time}'::time {operator} {local_time} < '{self.to_time}'::time)"


class DateRange(TimeWindow):
    """Shared date and optional daily time filters for call analytics."""
    def __init__(
        self,
        from_date: Optional[date] = Query(default=None, description="Start date (default: today in IST)"),
        to_date: Optional[date] = Query(default=None, description="End date (default: today in IST)"),
        from_time: Optional[str] = Query(default=None),
        to_time: Optional[str] = Query(default=None),
    ):
        super().__init__(from_time, to_time)
        today = datetime.now(IST).date()
        self.from_date = from_date or today
        self.to_date = to_date or today
