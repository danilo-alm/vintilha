-- Each person reads their banks with their own Pluggy keys. Nothing is authorized or revoked by this
-- service any more, so the revocation queue goes away with the provider that needed it.
DROP TRIGGER finance_record_revocation ON vintilha.open_finance_connections;
DROP FUNCTION vintilha_jobs.finance_record_revocation();
DROP TABLE vintilha_jobs.finance_revocations;

-- Connections of the former provider cannot be read by any key. What they imported stays in the ledger.
ALTER TABLE vintilha.open_finance_connections NO FORCE ROW LEVEL SECURITY;
DELETE FROM vintilha.open_finance_connections WHERE coalesce(data->>'provider','polp') <> 'pluggy';
ALTER TABLE vintilha.open_finance_connections FORCE ROW LEVEL SECURITY;

-- The identifier is typed by the person: another space having the same one says nothing about it.
DROP INDEX vintilha.open_finance_external_identity;
CREATE UNIQUE INDEX open_finance_external_identity ON vintilha.open_finance_connections(tenant_id,(data->>'externalId'));

-- One pair of keys per space. Removing them deletes the row, envelope included.
CREATE TABLE vintilha.open_finance_keys (
  tenant_id uuid PRIMARY KEY REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  version integer NOT NULL CHECK(version > 0),
  hint text NOT NULL CHECK(length(hint) <= 4),
  saved_at timestamptz NOT NULL,
  refused_at timestamptz,
  secret text NOT NULL
);
ALTER TABLE vintilha.open_finance_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.open_finance_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.open_finance_keys
  USING(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id = nullif(current_setting('vintilha.tenant_id',true),'')::uuid);
GRANT SELECT,INSERT,UPDATE,DELETE ON vintilha.open_finance_keys TO vintilha_web;
GRANT SELECT,UPDATE(refused_at) ON vintilha.open_finance_keys TO vintilha_worker;
