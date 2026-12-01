-- Multi-tenant firm root. New pricing/proposal tables reference this; existing tables unchanged.
CREATE TABLE IF NOT EXISTS firms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  short_name TEXT NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Default firm for this product (SSA). Stable id for seeds and tests.
INSERT INTO firms (id, name, short_name, active)
VALUES (
  '00000000-0000-4000-8000-0000000000f1',
  'SSA Chartered Accountants',
  'SSA',
  TRUE
)
ON CONFLICT (id) DO NOTHING;
