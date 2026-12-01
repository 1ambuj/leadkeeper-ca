-- Monthly firm / consultant targets (money = BIGINT paise).

CREATE TABLE IF NOT EXISTS targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES firms(id),
  scope TEXT NOT NULL CHECK (scope IN ('firm', 'consultant')),
  user_id UUID REFERENCES users(id),
  month DATE NOT NULL,
  target_new_leads INTEGER NOT NULL DEFAULT 0 CHECK (target_new_leads >= 0),
  target_won_count INTEGER NOT NULL DEFAULT 0 CHECK (target_won_count >= 0),
  target_won_value_paise BIGINT NOT NULL DEFAULT 0 CHECK (target_won_value_paise >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (scope = 'firm' AND user_id IS NULL)
    OR (scope = 'consultant' AND user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_targets_firm_month
  ON targets (firm_id, month)
  WHERE scope = 'firm';

CREATE UNIQUE INDEX IF NOT EXISTS uq_targets_consultant_month
  ON targets (firm_id, user_id, month)
  WHERE scope = 'consultant';

CREATE INDEX IF NOT EXISTS idx_targets_firm_id ON targets (firm_id);
CREATE INDEX IF NOT EXISTS idx_targets_user_id ON targets (user_id);
CREATE INDEX IF NOT EXISTS idx_targets_month ON targets (month);
