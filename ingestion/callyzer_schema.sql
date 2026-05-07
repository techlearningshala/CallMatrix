-- ============================================================
-- callyzer_calls — one row per call record from Callyzer
-- ============================================================
CREATE TABLE IF NOT EXISTS callyzer_calls (
    call_id       TEXT PRIMARY KEY,
    direction     TEXT,           -- inbound | outbound
    status        TEXT,           -- connected | missed | other
    disposition   TEXT,           -- crm_status from Callyzer
    start_time    TIMESTAMPTZ,
    call_duration INT,            -- total seconds
    talk_time     INT,            -- same as duration for connected calls
    agent_name    TEXT,
    agent_number  TEXT,           -- emp_country_code + emp_number
    agent_code    TEXT,           -- emp_code
    client_name   TEXT,
    client_number TEXT,           -- client_country_code + client_number
    lead_id       TEXT,
    recording_url TEXT,
    note          TEXT,
    raw           JSONB,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    updated_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_callyzer_start_time    ON callyzer_calls (start_time);
CREATE INDEX IF NOT EXISTS idx_callyzer_agent_name    ON callyzer_calls (agent_name);
CREATE INDEX IF NOT EXISTS idx_callyzer_agent_number  ON callyzer_calls (agent_number);
CREATE INDEX IF NOT EXISTS idx_callyzer_client_number ON callyzer_calls (client_number);
CREATE INDEX IF NOT EXISTS idx_callyzer_status        ON callyzer_calls (status);
CREATE INDEX IF NOT EXISTS idx_callyzer_lead_id       ON callyzer_calls (lead_id);

-- ============================================================
-- unified_calls — combines smartflo + callyzer for dashboard
-- ============================================================
CREATE OR REPLACE VIEW unified_calls AS
    SELECT
        call_id,
        direction,
        status,
        disposition,
        start_time,
        call_duration,
        talk_time,
        agent_name,
        agent_number,
        client_number,
        lead_id,
        recording_url,
        campaign_name,
        'smartflo' AS source,
        raw,
        created_at,
        updated_at
    FROM calls

    UNION ALL

    SELECT
        call_id,
        direction,
        status,
        disposition,
        start_time,
        call_duration,
        talk_time,
        agent_name,
        agent_number,
        client_number,
        lead_id,
        recording_url,
        NULL AS campaign_name,
        'callyzer' AS source,
        raw,
        created_at,
        updated_at
    FROM callyzer_calls;
