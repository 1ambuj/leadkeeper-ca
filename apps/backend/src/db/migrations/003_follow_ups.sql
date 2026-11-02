CREATE TABLE IF NOT EXISTS follow_ups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lead_id UUID NOT NULL REFERENCES leads(id),
    due_date DATE NOT NULL,
    due_time VARCHAR(5),
    type VARCHAR(30) NOT NULL CHECK (type IN (
        'Call',
        'WhatsApp',
        'Email',
        'Meeting',
        'Send proposal',
        'Collect documents'
    )),
    purpose TEXT NOT NULL,
    assigned_to_id UUID NOT NULL REFERENCES users(id),
    created_by_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN (
        'Pending',
        'Done',
        'Rescheduled',
        'Missed',
        'Cancelled'
    )),
    outcome VARCHAR(30) CHECK (outcome IS NULL OR outcome IN (
        'Spoke, interested',
        'Asked to call later',
        'No answer',
        'Wants a proposal',
        'Not interested',
        'Not now'
    )),
    outcome_note TEXT,
    completed_at TIMESTAMPTZ,
    completed_by_id UUID REFERENCES users(id),
    snooze_count INTEGER NOT NULL DEFAULT 0,
    next_follow_up_id UUID REFERENCES follow_ups(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_follow_up_per_lead
    ON follow_ups (lead_id)
    WHERE status = 'Pending';
