-- Query indexes for list/filter screens and reminder job.
-- Keeps the existing partial unique index one_pending_follow_up_per_lead (GR-01).

CREATE INDEX IF NOT EXISTS idx_leads_owner_id ON leads (owner_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads (status);
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads (mobile);
CREATE INDEX IF NOT EXISTS idx_leads_email ON leads (email);
CREATE INDEX IF NOT EXISTS idx_leads_pan ON leads (pan);

CREATE INDEX IF NOT EXISTS idx_follow_ups_assigned_status_due
    ON follow_ups (assigned_to_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_follow_ups_lead_id ON follow_ups (lead_id);

CREATE INDEX IF NOT EXISTS idx_consultations_lead_id ON consultations (lead_id);
