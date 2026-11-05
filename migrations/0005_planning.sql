-- Synthetic data only. Budgets, recurrences, goals, scenarios and dismissals live only in the encrypted
-- envelope; readable columns are opaque identifiers.
CREATE TABLE vintilha.planning_budgets (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_goals (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_recurrences (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_scenarios (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE vintilha.planning_dismissals (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id),
  id uuid NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (tenant_id, id)
);

ALTER TABLE vintilha.planning_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_budgets FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_goals FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_recurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_recurrences FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_scenarios FORCE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_dismissals ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.planning_dismissals FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_scope ON vintilha.planning_budgets
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.planning_goals
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.planning_recurrences
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.planning_scenarios
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
CREATE POLICY tenant_scope ON vintilha.planning_dismissals
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON
  vintilha.planning_budgets, vintilha.planning_goals, vintilha.planning_recurrences,
  vintilha.planning_scenarios, vintilha.planning_dismissals
  TO vintilha_web, vintilha_worker;
-- No DELETE, TRUNCATE, REFERENCES, DDL, ownership or role memberships in runtime.
