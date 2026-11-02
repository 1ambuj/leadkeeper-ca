-- In-app notifications. Unique dedupe_key stops the reminder job creating duplicates.
CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    lead_id UUID REFERENCES leads(id),
    follow_up_id UUID REFERENCES follow_ups(id),
    covering_for_user_id UUID REFERENCES users(id),
    dedupe_key TEXT NOT NULL,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT notifications_dedupe_key_unique UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id_read_at
    ON notifications (user_id, read_at);
