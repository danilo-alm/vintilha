-- Identity policy only. No financial content or runtime operational credentials.
CREATE TABLE vintilha_identity.access_accounts (
  user_id uuid PRIMARY KEY,
  model text NOT NULL DEFAULT 'user' CHECK (model = 'user'),
  role text NOT NULL DEFAULT 'participant' CHECK (role IN ('participant', 'administrator')),
  blocked boolean NOT NULL DEFAULT false,
  must_change_password boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  auth_valid_after bigint NOT NULL DEFAULT 0,
  FOREIGN KEY (model, user_id) REFERENCES vintilha_identity.records(model, id)
);
CREATE UNIQUE INDEX one_platform_administrator ON vintilha_identity.access_accounts(role)
  WHERE role = 'administrator';
-- Existing accounts are never promoted; require a password change at their next access.
INSERT INTO vintilha_identity.access_accounts(user_id)
  SELECT id FROM vintilha_identity.records WHERE model = 'user';
GRANT SELECT ON vintilha_identity.access_accounts TO vintilha_web;
GRANT INSERT (user_id) ON vintilha_identity.access_accounts TO vintilha_web;
GRANT UPDATE (blocked, must_change_password, auth_valid_after) ON vintilha_identity.access_accounts TO vintilha_web;
-- Creating a participant's empty, exclusive workspace still obeys FORCE RLS.
GRANT INSERT (id, owner_user_id) ON vintilha.tenants TO vintilha_web;

CREATE TABLE vintilha_identity.audit_events (
  id uuid PRIMARY KEY,
  actor_id uuid NOT NULL REFERENCES vintilha_identity.access_accounts(user_id),
  target_id uuid NOT NULL REFERENCES vintilha_identity.access_accounts(user_id),
  action text NOT NULL CHECK (action IN (
    'administrator.provisioned', 'participant.created', 'participant.blocked',
    'participant.reactivated', 'participant.password_reset', 'password.changed'
  )),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON vintilha_identity.audit_events TO vintilha_web;
-- No UPDATE/DELETE/TRUNCATE, JSON payload, password, email, token or financial field.

-- Revoke pre-migration sessions/challenges lacking request epoch/subject binding.
DELETE FROM vintilha_identity.records WHERE model IN ('session', 'verification');
CREATE INDEX identity_owner_model ON vintilha_identity.records(owner_id, model);
