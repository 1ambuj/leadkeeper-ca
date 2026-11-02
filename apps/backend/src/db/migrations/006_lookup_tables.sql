-- Replace fixed CHECK lists for lead source and closed reason with lookup tables.
-- Supports admin-managed sources/reasons (settings UI) without schema changes.

CREATE TABLE IF NOT EXISTS lead_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS closed_reasons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO lead_sources (id, name, active, sort_order) VALUES
    ('src-1', 'Referral', TRUE, 1),
    ('src-2', 'Website', TRUE, 2),
    ('src-3', 'Walk-in', TRUE, 3),
    ('src-4', 'Call', TRUE, 4),
    ('src-5', 'Manual', TRUE, 5),
    ('src-6', 'Other', TRUE, 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO closed_reasons (id, name, active, sort_order) VALUES
    ('clr-1', 'Price', TRUE, 1),
    ('clr-2', 'Went elsewhere', TRUE, 2),
    ('clr-3', 'No need', TRUE, 3),
    ('clr-4', 'No response', TRUE, 4),
    ('clr-5', 'Other', TRUE, 5)
ON CONFLICT (id) DO NOTHING;

-- Drop CHECK on leads.source (constraint name from inline CHECK in 002).
ALTER TABLE leads DROP CONSTRAINT IF EXISTS leads_source_check;

-- closed_reason had no CHECK in 002; widen to TEXT for free-form / lookup names.
ALTER TABLE leads
  ALTER COLUMN closed_reason TYPE TEXT;

-- Email and city optional in Quick Add UI → nullable in DB.
ALTER TABLE leads
  ALTER COLUMN email DROP NOT NULL,
  ALTER COLUMN city DROP NOT NULL;
