-- Change log for entity sync (D-54). Metadata only: no financial value, name or description.
CREATE TABLE vintilha.sync_cursors (
  tenant_id uuid PRIMARY KEY REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  seq bigint NOT NULL CHECK(seq > 0)
);
ALTER TABLE vintilha.sync_cursors ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.sync_cursors FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.sync_cursors
  USING(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE ON vintilha.sync_cursors TO vintilha_web,vintilha_worker;

CREATE TABLE vintilha.sync_changes (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  seq bigint NOT NULL CHECK(seq > 0),
  collection text NOT NULL CHECK(collection ~ '^[a-z][A-Za-z]*\.[a-z][A-Za-z]*$'),
  entity_id uuid NOT NULL,
  version integer NOT NULL CHECK(version > 0),
  op text NOT NULL CHECK(op IN ('upsert','delete')),
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id, seq)
);
ALTER TABLE vintilha.sync_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.sync_changes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.sync_changes
  USING(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid);
GRANT SELECT,INSERT ON vintilha.sync_changes TO vintilha_web,vintilha_worker;

-- Report files change outside the state store; a version makes them ordered sync entities.
ALTER TABLE vintilha.report_files ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version > 0);
