-- Synthetic data only. Physical classification: docs/modulos-persistentes.md (ledger and balance entries).
-- Financial values, dates, descriptions, categories and balances live only in the encrypted envelope.
CREATE TABLE vintilha.ledger_entries (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  account_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES vintilha.accounts(tenant_id, id)
);
CREATE TABLE vintilha.ledger_labels (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.ledger_requests (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  entry_id uuid NOT NULL,
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, entry_id),
  FOREIGN KEY (tenant_id, entry_id) REFERENCES vintilha.ledger_entries(tenant_id, id)
);
CREATE TABLE vintilha.balance_references (
  tenant_id uuid NOT NULL,
  account_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, account_id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES vintilha.accounts(tenant_id, id)
);

ALTER TABLE vintilha.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.ledger_entries FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.ledger_labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.ledger_labels FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.ledger_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.ledger_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.balance_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.balance_references FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_scope ON vintilha.ledger_entries
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.ledger_labels
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.ledger_requests
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.balance_references
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON
  vintilha.ledger_entries, vintilha.ledger_labels, vintilha.ledger_requests, vintilha.balance_references
  TO vintilha_web, vintilha_worker;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
