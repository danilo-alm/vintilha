CREATE TABLE vintilha.open_finance_connections (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  version integer NOT NULL CHECK(version > 0),
  data jsonb NOT NULL,
  secret text NOT NULL,
  PRIMARY KEY(tenant_id,id)
);
ALTER TABLE vintilha.open_finance_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.open_finance_connections FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.open_finance_connections
  USING(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE ON vintilha.open_finance_connections TO vintilha_web,vintilha_worker;
CREATE UNIQUE INDEX open_finance_external_identity ON vintilha.open_finance_connections((data->>'mode'),(data->>'externalId'));

-- An erased consent leaves only the opaque provider reference and mode, never financial content.
-- No tenant_id: this operational retry record deliberately survives tenant erasure.
CREATE TABLE vintilha_jobs.finance_revocations (
  id uuid PRIMARY KEY,
  external_id text NOT NULL,
  mode text NOT NULL CHECK(mode IN ('sandbox','production')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz
);
GRANT SELECT,DELETE ON vintilha_jobs.finance_revocations TO vintilha_worker;
GRANT UPDATE(attempts,next_attempt_at,confirmed_at) ON vintilha_jobs.finance_revocations TO vintilha_worker;
CREATE FUNCTION vintilha_jobs.finance_erasure_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(OLD.id::text || ':finance-flow',0));
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION vintilha_jobs.finance_erasure_lock() FROM PUBLIC;
CREATE TRIGGER finance_erasure_lock BEFORE DELETE ON vintilha.tenants
  FOR EACH ROW EXECUTE FUNCTION vintilha_jobs.finance_erasure_lock();
CREATE FUNCTION vintilha_jobs.finance_record_revocation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.data->>'status' <> 'revoked' THEN
    INSERT INTO vintilha_jobs.finance_revocations(id,external_id,mode)
      VALUES(OLD.id,OLD.data->>'externalId',OLD.data->>'mode') ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION vintilha_jobs.finance_record_revocation() FROM PUBLIC;
CREATE TRIGGER finance_record_revocation BEFORE DELETE ON vintilha.open_finance_connections
  FOR EACH ROW EXECUTE FUNCTION vintilha_jobs.finance_record_revocation();
