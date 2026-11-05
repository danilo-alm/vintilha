-- Tenant data keys (D-30, 02/11/2026): one DEK per tenant, purpose and version, stored only wrapped by
-- the KeyProvider (Google Cloud KMS in production). The newest version per (tenant, purpose) seals new
-- values; older versions stay readable. `secret` envelopes (format 2) reference `id` and no longer carry
-- a per-record wrapped DEK. Local development with synthetic data only: values sealed with the old
-- per-record format are discarded (readable-only tables, accounts and identity are kept).
TRUNCATE
  vintilha.ledger_requests, vintilha.ledger_entries, vintilha.balance_references,
  vintilha.card_charges, vintilha.cards,
  vintilha.planning_budgets, vintilha.planning_goals, vintilha.planning_recurrences,
  vintilha.planning_scenarios, vintilha.planning_dismissals,
  vintilha.invest_declarations, vintilha.invest_incomes, vintilha.networth_items;

CREATE TABLE vintilha.data_keys (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose ~ '^[a-z][a-z0-9-]{0,63}$'),
  version integer NOT NULL CHECK (version > 0),
  kek_reference text NOT NULL CHECK (length(kek_reference) BETWEEN 1 AND 2048),
  wrapped_key text NOT NULL CHECK (length(wrapped_key) BETWEEN 1 AND 16384),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, purpose, version)
);
ALTER TABLE vintilha.data_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.data_keys FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.data_keys
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
-- Keys are append-only for runtime: no UPDATE, DELETE, TRUNCATE, REFERENCES, DDL or ownership.
GRANT SELECT, INSERT ON vintilha.data_keys TO vintilha_web, vintilha_worker;
