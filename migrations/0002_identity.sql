-- Classification approved with readable email; see docs/classificacao-autenticacao.md.
-- This schema contains identity only, never financial payloads.
CREATE SCHEMA vintilha_identity AUTHORIZATION vintilha_migrator;
REVOKE ALL ON SCHEMA vintilha_identity FROM PUBLIC;
GRANT USAGE ON SCHEMA vintilha_identity TO vintilha_web;
CREATE TABLE vintilha_identity.records (
  model text NOT NULL CHECK (model IN ('user', 'account', 'session', 'verification', 'twoFactor')),
  id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  owner_model text NOT NULL DEFAULT 'user' CHECK (owner_model = 'user'),
  owner_id uuid,
  lookup text,
  version integer NOT NULL CHECK (version > 0),
  envelope text NOT NULL,
  PRIMARY KEY (model, id),
  UNIQUE (model, lookup),
  FOREIGN KEY (owner_model, owner_id) REFERENCES vintilha_identity.records(model, id)
);
CREATE UNIQUE INDEX exclusive_identity_tenant ON vintilha_identity.records(tenant_id) WHERE model = 'user';
GRANT SELECT, INSERT, UPDATE, DELETE ON vintilha_identity.records TO vintilha_web;
-- Pre-authentication lookup cannot depend on a financial tenant GUC. This table
-- has a purpose-built adapter and no generic financial RLS policy or worker grant.
