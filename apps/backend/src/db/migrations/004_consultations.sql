CREATE TABLE IF NOT EXISTS consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id),
    conducted_by_id UUID NOT NULL REFERENCES users(id),
    conducted_by_name VARCHAR(255) NOT NULL,
    date_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    mode VARCHAR(20) NOT NULL CHECK (mode IN ('Call', 'Meeting', 'Video')),
    attendees TEXT NOT NULL DEFAULT '',
    requirements_captured TEXT NOT NULL DEFAULT '',
    documents_received TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
