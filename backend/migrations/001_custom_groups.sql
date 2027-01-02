-- Apply to an existing database after the users table has been created.
-- These groups are independent of teams and users.reporting_to.
BEGIN;

CREATE TABLE IF NOT EXISTS custom_groups (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS custom_groups_name_lower_idx ON custom_groups (lower(btrim(name)));

CREATE TABLE IF NOT EXISTS custom_group_members (
    group_id INTEGER NOT NULL REFERENCES custom_groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS custom_group_members_user_idx ON custom_group_members (user_id);

INSERT INTO custom_groups (name) VALUES ('OJT'), ('BQ'), ('TQ'), ('MQ')
ON CONFLICT DO NOTHING;

COMMIT;
