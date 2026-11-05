-- Synthetic data only. Card identification, limits, cycles, installments and refunds live only in the
-- encrypted envelope; the readable columns are opaque identifiers needed for integrity.
CREATE TABLE vintilha.cards (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.card_charges (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL,
  card_id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, card_id) REFERENCES vintilha.cards(tenant_id, id)
);

ALTER TABLE vintilha.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.cards FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.card_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.card_charges FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.cards
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.card_charges
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON vintilha.cards, vintilha.card_charges TO vintilha_web, vintilha_worker;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
