-- Operational references only. No session, credential, report body or monetary value in this schema.
CREATE SCHEMA vintilha_jobs AUTHORIZATION vintilha_migrator;
REVOKE ALL ON SCHEMA vintilha_jobs FROM PUBLIC;
GRANT USAGE ON SCHEMA vintilha_jobs TO vintilha_web, vintilha_worker;

-- Identity's existing user->tenant relation is authoritative. Discovery exposes only eligible IDs,
-- never authentication records. Keyset pagination bounds each operation without disabling financial RLS.
CREATE FUNCTION vintilha_jobs.targets(after_id uuid, page_size integer)
RETURNS TABLE(tenant_id uuid, actor_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT r.tenant_id, a.user_id
  FROM vintilha_identity.records r
  JOIN vintilha_identity.access_accounts a ON a.user_id = r.id
  WHERE r.model = 'user' AND a.role = 'participant'
    AND NOT a.blocked AND NOT a.must_change_password
    AND r.tenant_id > after_id
  ORDER BY r.tenant_id LIMIT greatest(1, least(page_size, 100))
$$;
REVOKE ALL ON FUNCTION vintilha_jobs.targets(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vintilha_jobs.targets(uuid, integer) TO vintilha_worker;

-- Called again on the actual financial transaction. The SHARE lock serializes its commit with
-- account blocking/password reset/deletion. Runtime never receives SELECT on identity tables.
CREATE FUNCTION vintilha_jobs.authorize(space_id uuid, owner_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE eligible uuid;
BEGIN
  SELECT a.user_id INTO eligible FROM vintilha_identity.access_accounts a
    JOIN vintilha_identity.records r ON r.id = a.user_id AND r.model = 'user'
    WHERE a.user_id = $2 AND r.tenant_id = $1 AND a.role = 'participant'
      AND NOT a.blocked AND NOT a.must_change_password FOR SHARE OF a;
  RETURN eligible IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION vintilha_jobs.authorize(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vintilha_jobs.authorize(uuid, uuid) TO vintilha_worker;

CREATE TABLE vintilha_jobs.instances (
  id uuid PRIMARY KEY, heartbeat_at timestamptz NOT NULL, dispatched_at timestamptz,
  failure text CHECK (failure IN ('dispatch', 'queue'))
);
GRANT SELECT ON vintilha_jobs.instances TO vintilha_web;
GRANT SELECT, INSERT, UPDATE, DELETE ON vintilha_jobs.instances TO vintilha_worker;

-- Erasure tombstones outlive the erased tenant, like the administrative audit trail. An opaque
-- storage prefix is retained for seven days so a late network upload can be removed again.
-- No financial data or live tenant relation remains in these operational tombstones.
CREATE TABLE vintilha_jobs.erased_spaces (
  space_id uuid PRIMARY KEY, erased_at timestamptz NOT NULL DEFAULT now(), checked_at timestamptz
);
GRANT SELECT, DELETE ON vintilha_jobs.erased_spaces TO vintilha_worker;
GRANT UPDATE(checked_at) ON vintilha_jobs.erased_spaces TO vintilha_worker;
CREATE FUNCTION vintilha_jobs.record_erasure() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO vintilha_jobs.erased_spaces(space_id) VALUES(OLD.id) ON CONFLICT DO NOTHING;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION vintilha_jobs.record_erasure() FROM PUBLIC;
CREATE TRIGGER worker_record_erasure BEFORE DELETE ON vintilha.tenants
  FOR EACH ROW EXECUTE FUNCTION vintilha_jobs.record_erasure();

CREATE TABLE vintilha.report_files (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL, report_id uuid NOT NULL, locale text NOT NULL CHECK(locale IN ('pt-BR', 'en')),
  template_version integer NOT NULL DEFAULT 1 CHECK(template_version > 0),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'processing', 'ready', 'failed')),
  object_id uuid, CHECK ((status = 'ready') = (object_id IS NOT NULL)),
  attempts integer NOT NULL DEFAULT 0, attempt_id uuid, lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
  PRIMARY KEY(tenant_id, id), UNIQUE(tenant_id, report_id, locale, template_version),
  FOREIGN KEY(tenant_id, report_id) REFERENCES vintilha.report_versions(tenant_id, id) DEFERRABLE INITIALLY IMMEDIATE
);
ALTER TABLE vintilha.report_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.report_files FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.report_files
  USING(tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK(tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE ON vintilha.report_files TO vintilha_web, vintilha_worker;
CREATE INDEX report_files_pending ON vintilha.report_files(tenant_id, created_at) WHERE status IN ('pending', 'processing');
