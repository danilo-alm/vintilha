-- PDFs expire independently of report versions. Existing artifacts keep their original age.
ALTER TABLE vintilha.report_files ADD COLUMN expires_at timestamptz;
-- The owner backfills under the DDL lock in this migration transaction.
ALTER TABLE vintilha.report_files NO FORCE ROW LEVEL SECURITY;
UPDATE vintilha.report_files
SET expires_at = coalesce(completed_at, created_at) + interval '168 hours'
WHERE status = 'ready';
ALTER TABLE vintilha.report_files ADD CHECK ((status = 'ready') = (expires_at IS NOT NULL));

-- The cleanup queue contains only opaque storage coordinates. A new generation can replace
-- the report_files pointer without losing the old object's scheduled deletion.
CREATE TABLE vintilha_jobs.expiring_report_objects (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  file_id uuid NOT NULL,
  object_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, file_id, object_id)
);
CREATE INDEX expiring_report_objects_due ON vintilha_jobs.expiring_report_objects(expires_at);
INSERT INTO vintilha_jobs.expiring_report_objects
SELECT tenant_id, id, object_id, expires_at FROM vintilha.report_files WHERE status = 'ready';
ALTER TABLE vintilha.report_files FORCE ROW LEVEL SECURITY;

ALTER TABLE vintilha_jobs.expiring_report_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha_jobs.expiring_report_objects FORCE ROW LEVEL SECURITY;
CREATE POLICY record_report_object ON vintilha_jobs.expiring_report_objects
  TO vintilha_migrator USING (true) WITH CHECK (true);
CREATE POLICY expired_report_objects ON vintilha_jobs.expiring_report_objects
  TO vintilha_worker USING (expires_at <= now()) WITH CHECK (false);
GRANT SELECT, DELETE ON vintilha_jobs.expiring_report_objects TO vintilha_worker;

CREATE FUNCTION vintilha_jobs.record_report_object() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.expires_at IS NULL THEN
    NEW.expires_at := coalesce(NEW.completed_at, statement_timestamp()) + interval '168 hours';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.object_id IS NOT DISTINCT FROM OLD.object_id
    AND NEW.expires_at IS NOT DISTINCT FROM OLD.expires_at THEN
    RETURN NEW;
  END IF;
  INSERT INTO vintilha_jobs.expiring_report_objects(tenant_id, file_id, object_id, expires_at)
  VALUES (NEW.tenant_id, NEW.id, NEW.object_id, NEW.expires_at)
  ON CONFLICT (tenant_id, file_id, object_id) DO UPDATE SET expires_at = EXCLUDED.expires_at;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION vintilha_jobs.record_report_object() FROM PUBLIC;
CREATE TRIGGER record_report_object BEFORE INSERT OR UPDATE OF object_id, expires_at ON vintilha.report_files
  FOR EACH ROW WHEN (NEW.status = 'ready') EXECUTE FUNCTION vintilha_jobs.record_report_object();
