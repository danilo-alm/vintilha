-- Synthetic data only. Assets, declared positions, quotes, income events and net worth items live only in
-- the encrypted envelope; readable columns are opaque identifiers required for integrity.
CREATE TABLE vintilha.invest_assets (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.invest_declarations (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
CREATE TABLE vintilha.invest_quotes (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
CREATE TABLE vintilha.invest_incomes (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
CREATE TABLE vintilha.networth_items (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);

ALTER TABLE vintilha.invest_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_declarations ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_declarations FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_quotes FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.invest_incomes FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.networth_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.networth_items FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_scope ON vintilha.invest_assets
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.invest_declarations
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.invest_quotes
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.invest_incomes
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.networth_items
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON
  vintilha.invest_assets, vintilha.invest_declarations, vintilha.invest_quotes,
  vintilha.invest_incomes, vintilha.networth_items
  TO vintilha_web, vintilha_worker;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
