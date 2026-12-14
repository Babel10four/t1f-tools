-- Signed T1F sessions grant both roles read access through the server, never
-- through the Data API. No review content or roster belongs in this migration.
BEGIN;
CREATE SCHEMA t1f_reviews;
REVOKE ALL ON SCHEMA t1f_reviews FROM PUBLIC;

CREATE TABLE t1f_reviews.reports (
  month text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-]{1,64}$'),
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 120),
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'array' AND content <> '[]'::jsonb),
  PRIMARY KEY (month, slug)
);
ALTER TABLE t1f_reviews.reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON t1f_reviews.reports FROM PUBLIC;
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA t1f_reviews FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON t1f_reviews.reports FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
COMMIT;
