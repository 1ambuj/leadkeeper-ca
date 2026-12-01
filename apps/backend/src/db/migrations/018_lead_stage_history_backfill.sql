-- Append-only history backfill for existing leads. Safe to run twice.

ALTER TABLE lead_stage_history
  ADD COLUMN IF NOT EXISTS backfilled BOOLEAN NOT NULL DEFAULT FALSE;

-- (null → New) at created_at for every lead that lacks this backfilled birth row.
INSERT INTO lead_stage_history (lead_id, from_status, to_status, changed_by, changed_at, backfilled)
SELECT
  l.id,
  NULL,
  'New',
  l.created_by_id,
  l.created_at,
  TRUE
FROM leads l
WHERE NOT EXISTS (
  SELECT 1
  FROM lead_stage_history h
  WHERE h.lead_id = l.id
    AND h.backfilled = TRUE
    AND h.from_status IS NULL
    AND h.to_status = 'New'
);

-- (New → current) at last_activity_at when current status is not New.
INSERT INTO lead_stage_history (lead_id, from_status, to_status, changed_by, changed_at, backfilled)
SELECT
  l.id,
  'New',
  l.status,
  l.created_by_id,
  COALESCE(l.last_activity_at, l.created_at),
  TRUE
FROM leads l
WHERE l.status IS DISTINCT FROM 'New'
  AND NOT EXISTS (
    SELECT 1
    FROM lead_stage_history h
    WHERE h.lead_id = l.id
      AND h.backfilled = TRUE
      AND h.from_status = 'New'
      AND h.to_status = l.status
  );
