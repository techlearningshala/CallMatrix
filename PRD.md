Product Requirements Document
1. Goal
Build a Smartflo Analytics Dashboard to track:
•	Call performance 
•	Agent productivity 
•	Lead engagement 
•	Operational KPIs 
Primary Users
•	Sales Managers 
•	Ops / Leadership 
•	Team Leads 

2. Business Requirements
Core Metrics
Call Metrics
•	Total calls (daily, weekly, monthly) 
•	Total talk time 
•	Avg call duration 
•	Incoming vs Outgoing 
•	Missed calls 
•	Connected calls 
•	Productive calls (> configurable threshold) 

Agent Metrics
•	Total calls per agent 
•	Talk time per agent 
•	Avg duration 
•	Connect rate 
•	Leaderboard ranking 

Lead Metrics
•	Calls per lead 
•	Multi-agent touch 
•	Repeat attempts 
•	Conversion proxy (connected calls) 

Operational Metrics
•	Call distribution by hour 
•	Campaign performance 
•	SLA (if needed later) 

3. Functional Requirements
3.1 Dashboard Pages
(A) Overview Dashboard
•	KPIs (cards): 
o	total calls 
o	talk time 
o	connected % 
o	missed % 
•	Graphs: 
o	calls over time 
o	inbound vs outbound 
o	hourly distribution 

(B) Employee Leaderboard
•	Table: 
o	agent name 
o	total calls 
o	talk time 
o	avg duration 
o	connect rate 

(C) Call Logs
•	Table: 
o	call_id 
o	agent 
o	number 
o	duration 
o	status 
o	timestamp 
•	Filters: 
o	date range 
o	agent 
o	direction 
o	duration 

(D) Leads
•	Table: 
o	phone 
o	calls count 
o	last contacted 
o	agents involved 

(E) Campaign / Source
•	Calls per campaign 
•	performance split 

(F) Settings
•	productive call threshold (default: 60 sec) 
•	timezone 
•	data refresh interval 

4. Non-Functional Requirements
•	Data delay: up to 5–15 mins acceptable 
•	Availability: 99.5% 
•	Query latency: < 2 sec 
•	Scalability: 100k+ calls/day 
•	Secure API access 

5. System Architecture
High-Level Flow
Smartflo API → Ingestion Service → DB → Backend API → Frontend Dashboard

Components
1. Ingestion Service
•	Python (recommended) 
•	Runs via cron / scheduler 
•	Pulls data from Smartflo CDR API 

2. Database
•	PostgreSQL (recommended) 
•	JSONB for raw payload 

3. Backend
•	FastAPI / Node.js 
•	Aggregation APIs 

4. Frontend
•	React + chart library 

5. Scheduler
•	Cron / Kubernetes CronJob 

6. Data Ingestion Design
Strategy: Sliding Window Polling
from_date = now - 30 minutes
to_date   = now
•	Runs every 5–10 minutes 
•	Handles: 
o	late updates 
o	missed records 

API Call Example
curl -X GET "https://api-smartflo.tatateleservices.com/v1/call/records?from_date=2026-05-01 10:00:00&to_date=2026-05-01 10:30:00&page=1&limit=100"

Pagination Handling
while True:
    fetch page
    if results < limit:
        break
    page += 1

Idempotency
•	Primary key: call_id 
•	Use UPSERT 

7. Database Design
7.1 Calls Table
CREATE TABLE calls (
  call_id TEXT PRIMARY KEY,
  uuid TEXT,

  direction TEXT,
  status TEXT,

  start_time TIMESTAMP,
  end_time TIMESTAMP,

  call_duration INT,
  talk_time INT,

  agent_name TEXT,
  agent_number TEXT,

  client_number TEXT,
  lead_id TEXT,

  campaign_name TEXT,

  recording_url TEXT,

  raw JSONB,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

7.2 Aggregation Table (optional optimization)
daily_metrics (
  date DATE,
  total_calls INT,
  total_talk_time INT,
  connected_calls INT,
  missed_calls INT
);

8. Data Transformation Rules
Timestamp
start_time = parse(date + " " + time)
end_time   = parse(end_stamp)

Status normalization
if status == "answered":
    final_status = "connected"
elif status == "missed":
    final_status = "missed"
else:
    final_status = "other"

Productive call
productive = call_duration > 60

9. Backend APIs
Overview
GET /dashboard/overview
Response:
{
  "total_calls": 1200,
  "incoming": 600,
  "outgoing": 600,
  "talk_time": 34000
}

Leaderboard
GET /dashboard/agents

Call Logs
GET /calls?from=&to=&agent=&direction=

Leads
GET /leads

10. Queries
Total Calls
SELECT COUNT(*) FROM calls WHERE start_time::date = CURRENT_DATE;

Talk Time
SELECT SUM(talk_time) FROM calls;

Leaderboard
SELECT agent_name, COUNT(*), SUM(talk_time)
FROM calls
GROUP BY agent_name
ORDER BY COUNT(*) DESC;

11. Frontend Design
Stack
•	React 
•	Recharts / Chart.js 

Key Components
•	KPI cards 
•	Tables (sortable/filterable) 
•	Graphs 

12. Deployment
Option A (Recommended: Kubernetes)
•	ingestion → CronJob 
•	backend → Deployment + Service 
•	frontend → static hosting 

Option B (Simple)
•	VM + Docker Compose 

13. Observability
Metrics
•	ingestion success/failure 
•	API latency 
Stack
•	Prometheus 
•	Grafana 

14. Failure Handling
API failure
•	retry with backoff 
Partial ingestion
•	sliding window ensures recovery 
Duplicate data
•	handled via UPSERT 

15. Security
•	API key stored securely (env/secret manager) 
•	HTTPS only 
•	Role-based UI access 

16. Scaling Strategy
Phase 1
•	Single DB + cron ingestion 
Phase 2
•	Partition tables by date 
•	add caching (Redis) 

17. Future Enhancements
•	Real-time dashboards (webhooks) 
•	Alerts (low connect rate) 
•	AI insights 
•	Forecasting 

18. Implementation Plan
Phase 1 (Core)
•	ingestion 
•	DB 
•	basic dashboard 
Phase 2
•	leaderboard 
•	filters 
Phase 3
•	optimization 
•	alerts 


