# Time-window filtering

Call Log, Employees, Dashboard, Leads, and Missed Calls support a daily call-start window alongside the date range. Choose a preset or enter two times, then select **Apply**. **Clear** restores the full day.

Times use Asia/Kolkata (IST). A window includes its start and excludes its end, so 15:00–16:00 includes calls starting at 15:00 and excludes calls starting at 16:00. Overnight windows such as 22:00–02:00 match both portions of each selected calendar date.

The API accepts optional `from_time` and `to_time` values in `HH:MM` format. Supply both values and make them different. Invalid windows return HTTP 422.

Missed Calls filters the inbound missed calls while retaining callbacks across the selected dates. Employee attendance uses the existing daily 320-point threshold with the filtered calls. Audit scores remain based on the selected dates.

Run backend tests from `backend` with `python -m unittest discover -s tests -p test_time_windows.py`. Run the frontend production build from `frontend` with `npm run build`.
