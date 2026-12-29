from datetime import date
from typing import Optional

import asyncpg
from fastapi import Query

import db


def get_pool() -> asyncpg.Pool:
    return db.pool()


class DateRange:
    """
    Shared date filter for all analytics endpoints.
    Defaults both bounds to today when not provided.
    """
    def __init__(
        self,
        from_date: Optional[date] = Query(default=None, description="Start date (default: today)"),
        to_date: Optional[date] = Query(default=None, description="End date (default: today)"),
    ):
        today = date.today()
        self.from_date = from_date or today
        self.to_date = to_date or today
