-- Proof with synthetic data only. Roles are provisioned outside web/worker.
-- Physical column classification and exposure: docs/seguranca-multitenant.md.
CREATE SCHEMA vintilha AUTHORIZATION vintilha_migrator;
REVOKE ALL ON SCHEMA vintilha FROM PUBLIC;
GRANT USAGE ON SCHEMA vintilha TO vintilha_web, vintilha_worker;

CREATE TABLE vintilha.tenants (
  id uuid PRIMARY KEY,
  owner_user_id uuid NOT NULL UNIQUE
);
CREATE TABLE vintilha.accounts (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.account_requests (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  account_id uuid NOT NULL,
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, account_id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES vintilha.accounts(tenant_id, id)
);

ALTER TABLE vintilha.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.account_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.account_requests FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_scope ON vintilha.tenants
  USING (id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.accounts
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.account_requests
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);

GRANT SELECT ON vintilha.tenants TO vintilha_web, vintilha_worker;
GRANT SELECT, INSERT, UPDATE ON vintilha.accounts, vintilha.account_requests TO vintilha_web, vintilha_worker;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
