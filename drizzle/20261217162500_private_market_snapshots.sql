-- One versioned, state-partitioned snapshot for the signed-in Loan Calculator.
-- Read only through the existing server-side PostgreSQL connection.
CREATE SCHEMA t1f_internal;
REVOKE ALL ON SCHEMA t1f_internal FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE t1f_internal.loan_calculator_market_snapshots (
  source_version text NOT NULL,
  state text NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
  last_updated date NOT NULL,
  data_through date NOT NULL CHECK (data_through <= last_updated),
  cities jsonb NOT NULL CHECK (jsonb_typeof(cities) = 'array' AND jsonb_array_length(cities) > 0),
  PRIMARY KEY (source_version, state)
);
ALTER TABLE t1f_internal.loan_calculator_market_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE t1f_internal.loan_calculator_market_snapshots FROM PUBLIC, anon, authenticated, service_role;
