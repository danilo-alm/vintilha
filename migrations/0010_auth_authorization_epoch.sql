-- Repair development databases that applied the initial administration migration
-- before the authorization epoch and owner index were added to it.
ALTER TABLE vintilha_identity.access_accounts
  ADD COLUMN IF NOT EXISTS auth_valid_after bigint NOT NULL DEFAULT 0;
GRANT UPDATE (auth_valid_after) ON vintilha_identity.access_accounts TO vintilha_web;
CREATE INDEX IF NOT EXISTS identity_owner_model
  ON vintilha_identity.records(owner_id, model);

-- Older sessions/challenges do not carry the request epoch/subject binding.
-- Preserve users, password hashes, access policy and all financial records.
DELETE FROM vintilha_identity.records WHERE model IN ('session', 'verification');
