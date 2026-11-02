-- One row per finished Excel/CSV import (admin sees all; consultant sees own).
CREATE TABLE IF NOT EXISTS import_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    file_name TEXT NOT NULL,
    file_hash TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    imported INTEGER NOT NULL DEFAULT 0,
    skipped INTEGER NOT NULL DEFAULT 0,
    errored INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_import_history_user_id_created_at
    ON import_history (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_import_history_file_hash
    ON import_history (file_hash);
