-- Pending modules of the development application (02/11/2026). Same physical shape as 0007:
-- readable metadata in `data`, only financial values in the AES-GCM `secret` envelope (D-36).
-- Runtime roles have no DELETE: a removal is a tombstone written by the state store.
CREATE TABLE vintilha.ledger_rules (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.ledger_views (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.ledger_batches (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
-- Exchange rates are public market data with an explicit source and date.
CREATE TABLE vintilha.fx_rates (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.reconciliations (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.import_batches (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.review_dismissals (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.attachments (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.card_obligations (
  tenant_id uuid NOT NULL, id uuid NOT NULL, card_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, card_id) REFERENCES vintilha.cards(tenant_id, id));
CREATE TABLE vintilha.planning_envelopes (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.invest_operations (
  tenant_id uuid NOT NULL, id uuid NOT NULL, asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id));
CREATE TABLE vintilha.invest_events (
  tenant_id uuid NOT NULL, id uuid NOT NULL, asset_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES vintilha.invest_assets(tenant_id, id));
CREATE TABLE vintilha.shared_expenses (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.notifications (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.notification_preferences (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.report_versions (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.report_schedules (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.period_closings (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, secret text, PRIMARY KEY (tenant_id, id));
CREATE TABLE vintilha.api_tokens (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id), id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0), data jsonb NOT NULL, PRIMARY KEY (tenant_id, id));

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'ledger_rules','ledger_views','ledger_batches','fx_rates','reconciliations','import_batches',
    'review_dismissals','attachments','card_obligations','planning_envelopes','invest_operations',
    'invest_events','shared_expenses','notifications','notification_preferences','report_versions',
    'report_schedules','period_closings','api_tokens']
  LOOP
    EXECUTE format('ALTER TABLE vintilha.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE vintilha.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_scope ON vintilha.%I
      USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)$p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON vintilha.%I TO vintilha_web, vintilha_worker', t);
  END LOOP;
END $$;
