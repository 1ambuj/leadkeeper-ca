-- Service catalogue and append-only price book (money = BIGINT paise).

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES firms(id),
  name TEXT NOT NULL,
  family TEXT NOT NULL CHECK (family IN (
    'Recurring', 'Annual', 'One-time', 'Notice', 'Advisory'
  )),
  billing_type TEXT NOT NULL CHECK (billing_type IN (
    'One-time', 'Monthly', 'Yearly'
  )),
  unit TEXT NOT NULL,
  gst_rate_percent NUMERIC(5, 2) NOT NULL CHECK (gst_rate_percent >= 0),
  requires_acceptance_check BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_services_firm_id ON services (firm_id);

CREATE TABLE IF NOT EXISTS service_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id UUID NOT NULL REFERENCES firms(id),
  service_id UUID NOT NULL REFERENCES services(id),
  standard_paise BIGINT NOT NULL,
  minimum_paise BIGINT NOT NULL,
  effective_from DATE NOT NULL,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (minimum_paise > 0),
  CHECK (minimum_paise <= standard_paise),
  UNIQUE (service_id, effective_from)
);

CREATE INDEX IF NOT EXISTS idx_service_prices_firm_id ON service_prices (firm_id);
CREATE INDEX IF NOT EXISTS idx_service_prices_service_id ON service_prices (service_id);
CREATE INDEX IF NOT EXISTS idx_service_prices_created_by ON service_prices (created_by);
CREATE INDEX IF NOT EXISTS idx_service_prices_service_effective
  ON service_prices (service_id, effective_from);

CREATE OR REPLACE FUNCTION reject_service_prices_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'service_prices is append-only: UPDATE and DELETE are not allowed';
END;
$$;

DROP TRIGGER IF EXISTS trg_service_prices_no_update ON service_prices;
CREATE TRIGGER trg_service_prices_no_update
  BEFORE UPDATE ON service_prices
  FOR EACH ROW
  EXECUTE FUNCTION reject_service_prices_mutation();

DROP TRIGGER IF EXISTS trg_service_prices_no_delete ON service_prices;
CREATE TRIGGER trg_service_prices_no_delete
  BEFORE DELETE ON service_prices
  FOR EACH ROW
  EXECUTE FUNCTION reject_service_prices_mutation();
