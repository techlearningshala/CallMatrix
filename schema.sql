-- ============================================================
-- calls — one row per CDR record from Smartflo
-- ============================================================
CREATE TABLE IF NOT EXISTS calls (
    call_id       TEXT PRIMARY KEY,
    uuid          TEXT,
    direction     TEXT,           -- inbound | outbound
    status        TEXT,           -- connected | missed | other (normalised)
    disposition   TEXT,           -- raw disposition from Smartflo e.g. BUSY, Undisposed
    start_time    TIMESTAMPTZ,
    end_time      TIMESTAMPTZ,
    call_duration INT,            -- total seconds including ringing
    talk_time     INT,            -- answered_seconds — actual conversation time
    agent_name    TEXT,
    agent_number  TEXT,
    client_number TEXT,
    lead_id       TEXT,
    campaign_name TEXT,
    campaign_id   TEXT,
    recording_url TEXT,
    raw           JSONB,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calls_start_time    ON calls (start_time);
CREATE INDEX IF NOT EXISTS idx_calls_agent_name    ON calls (agent_name);
CREATE INDEX IF NOT EXISTS idx_calls_agent_number  ON calls (agent_number);
CREATE INDEX IF NOT EXISTS idx_calls_lead_id       ON calls (lead_id);
CREATE INDEX IF NOT EXISTS idx_calls_campaign_name ON calls (campaign_name);
CREATE INDEX IF NOT EXISTS idx_calls_status        ON calls (status);
CREATE INDEX IF NOT EXISTS idx_calls_client_number ON calls (client_number);

-- ============================================================
-- teams — logical groups of agents (managed in Settings/Teams)
-- ============================================================
CREATE TABLE IF NOT EXISTS teams (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- team_members — which agent numbers belong to which team
-- agent_number matches calls.agent_number
-- ============================================================
CREATE TABLE IF NOT EXISTS team_members (
    team_id      INT  NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
    agent_number TEXT NOT NULL,
    agent_name   TEXT,
    PRIMARY KEY (team_id, agent_number)
);

CREATE INDEX IF NOT EXISTS idx_team_members_agent_number ON team_members (agent_number);

-- ============================================================
-- daily_targets — per-team daily call targets (set in Settings)
-- ============================================================
CREATE TABLE IF NOT EXISTS daily_targets (
    id          SERIAL PRIMARY KEY,
    team_id     INT  REFERENCES teams (id) ON DELETE CASCADE,  -- NULL = org-wide target
    target_type TEXT NOT NULL,   -- e.g. daily_calls, talk_time
    value       INT  NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (team_id, target_type)
);

-- ============================================================
-- blacklisted_numbers — excluded from all analytics & reports
-- ============================================================
CREATE TABLE IF NOT EXISTS blacklisted_numbers (
    phone_number TEXT PRIMARY KEY,
    reason       TEXT,
    created_at   TIMESTAMPTZ DEFAULT NOW()
);
