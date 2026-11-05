-- Policy change (02/11/2026): only financial values are encrypted. Dates, categories, names, statuses and
-- other metadata are readable columns/JSON so SQL can filter them; money lives in the encrypted `secret`
-- envelope. Local development only, with synthetic data: the financial tables are dropped and recreated.
-- Identity tables and vintilha.tenants are untouched.
DROP TABLE IF EXISTS
  vintilha.ledger_requests, vintilha.ledger_entries, vintilha.ledger_labels, vintilha.balance_references,
  vintilha.card_charges, vintilha.cards,
  vintilha.planning_budgets, vintilha.planning_goals, vintilha.planning_recurrences,
  vintilha.planning_scenarios, vintilha.planning_dismissals,
  vintilha.invest_declarations, vintilha.invest_quotes, vintilha.invest_incomes, vintilha.invest_assets,
  vintilha.networth_items, vintilha.account_requests, vintilha.accounts;

CREATE TABLE vintilha.accounts (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.account_requests (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  account_id uuid NOT NULL,
  data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, account_id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES vintilha.accounts(tenant_id, id)
);
-- `data` holds the readable fields; `secret` is the AES-GCM envelope of the financial values only.
CREATE TABLE vintilha.ledger_entries (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  account_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text,
  entry_date text GENERATED ALWAYS AS (data->>'date') STORED,
  dest_date text GENERATED ALWAYS AS (data->>'destinationDate') STORED,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, account_id) REFERENCES vintilha.accounts(tenant_id, id)
);
CREATE INDEX ledger_entries_date ON vintilha.ledger_entries (tenant_id, entry_date);
CREATE INDEX ledger_entries_dest_date ON vintilha.ledger_entries (tenant_id, dest_date);
CREATE TABLE vintilha.ledger_labels (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.ledger_requests (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  entry_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, entry_id),
  FOREIGN KEY (tenant_id, entry_id) REFERENCES vintilha.ledger_entries(tenant_id, id)
);
-- One reference per account: `id` is the account id.
CREATE TABLE vintilha.balance_references (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, id) REFERENCES vintilha.accounts(tenant_id, id)
);
CREATE TABLE vintilha.cards (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.card_charges (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  card_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, card_id) REFERENCES vintilha.cards(tenant_id, id)
);
CREATE TABLE vintilha.planning_budgets (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_goals (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_recurrences (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_scenarios (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_dismissals (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.invest_assets (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.invest_declarations (
  tenant_id uuid NOT NULL, id uuid NOT NULL, asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
-- Quotes are public market prices, not the user's financial position: readable.
CREATE TABLE vintilha.invest_quotes (
  tenant_id uuid NOT NULL, id uuid NOT NULL, asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
CREATE TABLE vintilha.invest_incomes (
  tenant_id uuid NOT NULL, id uuid NOT NULL, asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id)
);
CREATE TABLE vintilha.networth_items (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'accounts','account_requests','ledger_entries','ledger_labels','ledger_requests','balance_references',
    'cards','card_charges','planning_budgets','planning_goals','planning_recurrences','planning_scenarios',
    'planning_dismissals','invest_assets','invest_declarations','invest_quotes','invest_incomes','networth_items']
  LOOP
    EXECUTE format('ALTER TABLE vintilha.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE vintilha.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_scope ON vintilha.%I
      USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)$p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON vintilha.%I TO vintilha_web, vintilha_worker', t);
  END LOOP;
END $$;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
