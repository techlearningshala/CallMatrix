import unittest
from datetime import date
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI, HTTPException

from deps import DateRange, TimeWindow
from routers import calls, dashboard, employees, leads, missed_calls


class TimeWindowTests(unittest.TestCase):
    def test_routes_expose_time_parameters(self):
        app = FastAPI()
        for prefix, router in (("/calls", calls.router), ("/employees", employees.router),
                               ("/dashboard", dashboard.router), ("/leads", leads.router),
                               ("/missed-calls", missed_calls.router)):
            app.include_router(router, prefix=prefix)
        paths = app.openapi()["paths"]
        for path in ("/calls", "/employees/attendance", "/employees/daily-breakdown",
                     "/employees/second-calls", "/dashboard/summary", "/dashboard/daily-activity",
                     "/leads/engagement-stats", "/missed-calls"):
            params = {p["name"] for p in paths[path]["get"]["parameters"]}
            self.assertTrue({"from_time", "to_time"} <= params, path)

    def test_no_window(self):
        self.assertEqual(TimeWindow(None, None).sql(), "")

    def test_daytime_and_overnight_windows(self):
        daytime = TimeWindow("15:00", "16:00").sql("c.start_time")
        self.assertIn("c.start_time AT TIME ZONE 'Asia/Kolkata'", daytime)
        self.assertIn(">= '15:00'::time AND", daytime)
        self.assertIn("< '16:00'::time", daytime)
        self.assertIn(">= '22:00'::time OR", TimeWindow("22:00", "02:00").sql())

    def test_invalid_windows_are_rejected(self):
        for start, end in [
            ("15:00", None), (None, "16:00"), ("15:00", "15:00"),
            ("24:00", "01:00"), ("15:00' OR true --", "16:00"),
            ("3:00", "16:00"), ("15:61", "16:00"),
        ]:
            with self.subTest(start=start, end=end):
                with self.assertRaises(HTTPException) as exc:
                    TimeWindow(start, end)
                self.assertEqual(exc.exception.status_code, 422)


class QueryWindowTests(unittest.IsolatedAsyncioTestCase):
    async def test_call_log_rows_count_and_stats_share_window(self):
        pool = AsyncMock()
        pool.fetch.return_value = []
        pool.fetchval.return_value = 0
        pool.fetchrow.return_value = {"total": 0, "connected": 0, "avg_duration": None}
        dates = DateRange(date(2026, 1, 1), date(2026, 1, 2), "15:00", "16:00")
        with patch.object(calls.permissions, "get_visible_agent_names", AsyncMock(return_value=[])):
            result = await calls.call_log(
                dates=dates, agent=None, direction=None, status=None, search=None,
                page=1, limit=50, source="all", call_type=None, team_id=None,
                has_recording=None, min_duration=None, max_duration=None,
                min_talk_time=None, max_talk_time=None, pool=pool, _user={},
            )
        self.assertEqual(result["total"], 0)
        for query in (pool.fetch, pool.fetchval, pool.fetchrow):
            self.assertIn(dates.sql(), query.await_args.args[0])

    async def test_employee_calls_count_uses_same_window(self):
        pool = AsyncMock()
        pool.fetch.return_value = []
        pool.fetchval.return_value = 0
        dates = DateRange(date(2026, 1, 1), date(2026, 1, 2), "22:00", "02:00")
        await employees.employee_calls(
            agent_number="123", dates=dates, page=1, limit=20,
            source="all", team_id=None, pool=pool, _user={},
        )
        for query in (pool.fetch, pool.fetchval):
            self.assertIn(dates.sql(), query.await_args.args[0])


if __name__ == "__main__":
    unittest.main()
