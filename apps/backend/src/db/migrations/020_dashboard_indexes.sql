-- Indexes for GET /api/dashboard set-based queries.

CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads (created_at);
CREATE INDEX IF NOT EXISTS idx_leads_expected_close_date ON leads (expected_close_date);
CREATE INDEX IF NOT EXISTS idx_leads_statutory_deadline ON leads (statutory_deadline);

CREATE INDEX IF NOT EXISTS idx_lead_stage_history_lead_changed
  ON lead_stage_history (lead_id, changed_at);

CREATE INDEX IF NOT EXISTS idx_lead_stage_history_to_status_changed
  ON lead_stage_history (to_status, changed_at);

CREATE INDEX IF NOT EXISTS idx_follow_ups_assigned_due
  ON follow_ups (assigned_to_id, due_date);

CREATE INDEX IF NOT EXISTS idx_consultations_lead_created
  ON consultations (lead_id, created_at);
