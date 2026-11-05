-- Direct obligations are distinct from shared expenses. Monetary values stay in the envelope.
CREATE TABLE vintilha.personal_obligations (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
ALTER TABLE vintilha.personal_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.personal_obligations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.personal_obligations
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE ON vintilha.personal_obligations TO vintilha_web, vintilha_worker;
