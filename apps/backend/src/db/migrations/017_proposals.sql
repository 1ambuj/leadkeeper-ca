-- Proposals, versions, line items, approvals, events; lead fee columns; stage history.

ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS estimated_fee_paise BIGINT,
  ADD COLUMN IF NOT EXISTS expected_close_date DATE,
  ADD COLUMN IF NOT EXISTS statutory_deadline DATE;

CREATE TABLE IF NOT EXISTS proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES firms(id),
  lead_id UUID NOT NULL REFERENCES leads(id),
  current_version_no INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Draft',
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposals_firm_id ON proposals (firm_id);
CREATE INDEX IF NOT EXISTS idx_proposals_lead_id ON proposals (lead_id);
CREATE INDEX IF NOT EXISTS idx_proposals_created_by ON proposals (created_by);

CREATE TABLE IF NOT EXISTS proposal_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN (
    'Draft',
    'Pending approval',
    'Sent',
    'Negotiating',
    'Accepted',
    'Rejected',
    'Expired',
    'Superseded'
  )),
  validity_date DATE,
  subtotal_paise BIGINT NOT NULL DEFAULT 0,
  gst_paise BIGINT NOT NULL DEFAULT 0,
  total_paise BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  exclusions TEXT,
  assumptions TEXT,
  sent_at TIMESTAMPTZ,
  sent_via TEXT,
  accepted_at TIMESTAMPTZ,
  snapshot JSONB,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (proposal_id, version_no)
);

CREATE INDEX IF NOT EXISTS idx_proposal_versions_proposal_id ON proposal_versions (proposal_id);
CREATE INDEX IF NOT EXISTS idx_proposal_versions_created_by ON proposal_versions (created_by);

-- At most one Accepted version per proposal.
CREATE UNIQUE INDEX IF NOT EXISTS uq_proposal_versions_one_accepted
  ON proposal_versions (proposal_id)
  WHERE status = 'Accepted';

CREATE TABLE IF NOT EXISTS proposal_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id UUID NOT NULL REFERENCES proposal_versions(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES services(id),
  description TEXT NOT NULL DEFAULT '',
  quantity NUMERIC(12, 2) NOT NULL CHECK (quantity > 0),
  unit_standard_paise BIGINT NOT NULL,
  unit_minimum_paise BIGINT NOT NULL,
  unit_quoted_paise BIGINT NOT NULL,
  gst_rate_percent NUMERIC(5, 2) NOT NULL CHECK (gst_rate_percent >= 0),
  line_subtotal_paise BIGINT NOT NULL,
  line_gst_paise BIGINT NOT NULL,
  below_minimum_reason_code TEXT,
  below_minimum_comment TEXT,
  CHECK (unit_minimum_paise > 0),
  CHECK (unit_minimum_paise <= unit_standard_paise),
  CHECK (
    unit_quoted_paise >= unit_minimum_paise
    OR (
      below_minimum_reason_code IS NOT NULL
      AND length(trim(below_minimum_reason_code)) > 0
      AND below_minimum_comment IS NOT NULL
      AND char_length(below_minimum_comment) >= 20
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_proposal_items_version_id ON proposal_items (version_id);
CREATE INDEX IF NOT EXISTS idx_proposal_items_service_id ON proposal_items (service_id);

CREATE TABLE IF NOT EXISTS price_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id UUID NOT NULL REFERENCES proposal_versions(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES users(id),
  approver_id UUID REFERENCES users(id),
  reason TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'Pending' CHECK (decision IN (
    'Pending', 'Approved', 'Rejected'
  )),
  decision_comment TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_price_approvals_version_id ON price_approvals (version_id);
CREATE INDEX IF NOT EXISTS idx_price_approvals_requested_by ON price_approvals (requested_by);
CREATE INDEX IF NOT EXISTS idx_price_approvals_approver_id ON price_approvals (approver_id);

CREATE TABLE IF NOT EXISTS proposal_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id UUID NOT NULL REFERENCES proposal_versions(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  actor_id UUID REFERENCES users(id),
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proposal_events_version_id ON proposal_events (version_id);
CREATE INDEX IF NOT EXISTS idx_proposal_events_actor_id ON proposal_events (actor_id);

CREATE TABLE IF NOT EXISTS lead_stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by UUID REFERENCES users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lead_stage_history_lead_id ON lead_stage_history (lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_stage_history_changed_by ON lead_stage_history (changed_by);

-- Lock proposal_versions body once left Draft; status (and send/accept stamps) may still change.
CREATE OR REPLACE FUNCTION guard_proposal_version_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM 'Draft' THEN
    IF NEW.proposal_id IS DISTINCT FROM OLD.proposal_id
      OR NEW.version_no IS DISTINCT FROM OLD.version_no
      OR NEW.validity_date IS DISTINCT FROM OLD.validity_date
      OR NEW.subtotal_paise IS DISTINCT FROM OLD.subtotal_paise
      OR NEW.gst_paise IS DISTINCT FROM OLD.gst_paise
      OR NEW.total_paise IS DISTINCT FROM OLD.total_paise
      OR NEW.notes IS DISTINCT FROM OLD.notes
      OR NEW.exclusions IS DISTINCT FROM OLD.exclusions
      OR NEW.assumptions IS DISTINCT FROM OLD.assumptions
      OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
      OR NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION
        'proposal_versions row is locked after leaving Draft (only status / send / accept fields may change)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proposal_versions_lock_body ON proposal_versions;
CREATE TRIGGER trg_proposal_versions_lock_body
  BEFORE UPDATE ON proposal_versions
  FOR EACH ROW
  EXECUTE FUNCTION guard_proposal_version_immutable_fields();

-- Block item insert/update/delete when the parent version is not Draft.
CREATE OR REPLACE FUNCTION guard_proposal_items_when_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  version_status TEXT;
  target_version UUID;
BEGIN
  target_version := COALESCE(NEW.version_id, OLD.version_id);
  SELECT status INTO version_status
  FROM proposal_versions
  WHERE id = target_version;

  IF version_status IS NULL THEN
    RAISE EXCEPTION 'proposal_items: parent version not found';
  END IF;

  IF version_status IS DISTINCT FROM 'Draft' THEN
    RAISE EXCEPTION
      'proposal_items cannot be changed when version status is %', version_status;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proposal_items_lock_ins ON proposal_items;
CREATE TRIGGER trg_proposal_items_lock_ins
  BEFORE INSERT ON proposal_items
  FOR EACH ROW
  EXECUTE FUNCTION guard_proposal_items_when_locked();

DROP TRIGGER IF EXISTS trg_proposal_items_lock_upd ON proposal_items;
CREATE TRIGGER trg_proposal_items_lock_upd
  BEFORE UPDATE ON proposal_items
  FOR EACH ROW
  EXECUTE FUNCTION guard_proposal_items_when_locked();

DROP TRIGGER IF EXISTS trg_proposal_items_lock_del ON proposal_items;
CREATE TRIGGER trg_proposal_items_lock_del
  BEFORE DELETE ON proposal_items
  FOR EACH ROW
  EXECUTE FUNCTION guard_proposal_items_when_locked();

CREATE OR REPLACE FUNCTION reject_proposal_events_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'proposal_events is append-only: UPDATE and DELETE are not allowed';
END;
$$;

DROP TRIGGER IF EXISTS trg_proposal_events_no_update ON proposal_events;
CREATE TRIGGER trg_proposal_events_no_update
  BEFORE UPDATE ON proposal_events
  FOR EACH ROW
  EXECUTE FUNCTION reject_proposal_events_mutation();

DROP TRIGGER IF EXISTS trg_proposal_events_no_delete ON proposal_events;
CREATE TRIGGER trg_proposal_events_no_delete
  BEFORE DELETE ON proposal_events
  FOR EACH ROW
  EXECUTE FUNCTION reject_proposal_events_mutation();

CREATE OR REPLACE FUNCTION reject_lead_stage_history_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'lead_stage_history is append-only: UPDATE and DELETE are not allowed';
END;
$$;

DROP TRIGGER IF EXISTS trg_lead_stage_history_no_update ON lead_stage_history;
CREATE TRIGGER trg_lead_stage_history_no_update
  BEFORE UPDATE ON lead_stage_history
  FOR EACH ROW
  EXECUTE FUNCTION reject_lead_stage_history_mutation();

DROP TRIGGER IF EXISTS trg_lead_stage_history_no_delete ON lead_stage_history;
CREATE TRIGGER trg_lead_stage_history_no_delete
  BEFORE DELETE ON lead_stage_history
  FOR EACH ROW
  EXECUTE FUNCTION reject_lead_stage_history_mutation();
