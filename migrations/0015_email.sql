-- Transactional e-mail outbox. Nothing in the product requests a message yet.
-- Operational metadata stays apart from content: recipient, name and parameters exist only sealed,
-- under the tenant's RLS and DEK, and only while delivery can still need them.
CREATE TABLE vintilha_jobs.email_messages (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z0-9-]{0,40}$'),
  -- Hash of the caller's key: the key itself could carry something personal.
  idempotency_hash text NOT NULL CHECK (idempotency_hash ~ '^[a-f0-9]{64}$'),
  state text NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued', 'sending', 'retrying', 'accepted', 'failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  attempt_id uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  -- Closed vocabulary. A vendor's message never reaches this table.
  last_error text CHECK (last_error IN (
    'invalid-request', 'authentication', 'account-blocked', 'duplicate-request', 'rate-limited',
    'provider-unavailable', 'timeout', 'network', 'content-unreadable', 'expired', 'interrupted'
  )),
  -- An attempt may have reached the provider, so repeating by hand could duplicate the message.
  ambiguous boolean NOT NULL DEFAULT false,
  -- True exactly while sealed content is kept for a manual repeat.
  retryable boolean NOT NULL DEFAULT false,
  CHECK (NOT (retryable AND (ambiguous OR state <> 'failed'))),
  provider_message_id text CHECK (length(provider_message_id) <= 512),
  requested_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  UNIQUE (tenant_id, idempotency_hash)
);
CREATE INDEX email_messages_due ON vintilha_jobs.email_messages(next_attempt_at)
  WHERE state IN ('queued', 'retrying', 'sending');
CREATE INDEX email_messages_recent ON vintilha_jobs.email_messages(requested_at DESC, id DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON vintilha_jobs.email_messages TO vintilha_worker;
-- The panel's columns only: no tenant, owner, idempotency hash or provider id.
GRANT SELECT (id, kind, state, attempts, last_error, retryable, requested_at, updated_at, accepted_at)
  ON vintilha_jobs.email_messages TO vintilha_web;

CREATE TABLE vintilha.email_contents (
  tenant_id uuid NOT NULL REFERENCES vintilha.tenants(id) ON DELETE CASCADE,
  -- Like every internal reference: refuses a partial delete, deferred only by the account erasure.
  message_id uuid PRIMARY KEY REFERENCES vintilha_jobs.email_messages(id)
    DEFERRABLE INITIALLY IMMEDIATE,
  envelope text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_contents_tenant ON vintilha.email_contents(tenant_id);
ALTER TABLE vintilha.email_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE vintilha.email_contents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_scope ON vintilha.email_contents
  USING (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('vintilha.tenant_id', true), '')::uuid);
-- No grant to the web: nothing there reads or requests a message.
GRANT SELECT, INSERT, DELETE ON vintilha.email_contents TO vintilha_worker;

-- Published by the worker, the only process with the provider's key, for the web to read.
CREATE TABLE vintilha_jobs.email_provider_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  provider text NOT NULL,
  state text NOT NULL CHECK (state IN ('operational', 'not-configured', 'failed')),
  sender_address text,
  sender_verified boolean,
  domain_verified boolean,
  configuration jsonb NOT NULL,
  checked_at timestamptz NOT NULL
);
GRANT SELECT, INSERT, UPDATE ON vintilha_jobs.email_provider_state TO vintilha_worker;
GRANT SELECT ON vintilha_jobs.email_provider_state TO vintilha_web;

CREATE TABLE vintilha_jobs.email_control (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  paused boolean NOT NULL DEFAULT false,
  changed_at timestamptz
);
INSERT INTO vintilha_jobs.email_control(id) VALUES (true);
GRANT SELECT ON vintilha_jobs.email_control TO vintilha_web, vintilha_worker;

-- The web's only writes here, each a narrow and idempotent transition. Authorization and audit
-- happen in the administration adapter's transaction.
CREATE FUNCTION vintilha_jobs.email_set_paused(target boolean) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH changed AS (
    UPDATE vintilha_jobs.email_control SET paused = $1, changed_at = now()
    WHERE paused <> $1 RETURNING 1
  ) SELECT EXISTS (SELECT 1 FROM changed)
$$;
REVOKE ALL ON FUNCTION vintilha_jobs.email_set_paused(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vintilha_jobs.email_set_paused(boolean) TO vintilha_web;

-- Only `retryable` failures: the provider certainly refused every attempt. Repeating twice finds
-- nothing the second time, because the flag is consumed.
CREATE FUNCTION vintilha_jobs.email_retry_failed(batch_size integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH picked AS (
    SELECT id FROM vintilha_jobs.email_messages WHERE state = 'failed' AND retryable
    ORDER BY updated_at LIMIT greatest(1, least($1, 100)) FOR UPDATE SKIP LOCKED
  ), changed AS (
    UPDATE vintilha_jobs.email_messages m SET state = 'queued', attempts = 0, retryable = false,
      last_error = NULL, next_attempt_at = now(), updated_at = now()
    FROM picked WHERE m.id = picked.id RETURNING 1
  ) SELECT count(*)::integer FROM changed
$$;
REVOKE ALL ON FUNCTION vintilha_jobs.email_retry_failed(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vintilha_jobs.email_retry_failed(integer) TO vintilha_web;

ALTER TABLE vintilha_identity.audit_events DROP CONSTRAINT audit_events_action_check;
ALTER TABLE vintilha_identity.audit_events
  ADD CONSTRAINT audit_events_action_check CHECK (action IN (
    'administrator.provisioned', 'participant.created', 'participant.updated',
    'participant.blocked', 'participant.reactivated', 'participant.password_reset',
    'participant.sessions_revoked', 'participant.deleted', 'password.changed', 'session.started',
    'email.paused', 'email.resumed', 'email.retried'
  ));
