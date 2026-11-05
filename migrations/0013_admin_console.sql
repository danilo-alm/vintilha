-- Administration console: definitive deletion of a participant and a queryable audit trail.

-- 1. A participant's exclusive workspace can be erased as one unit. Every tenant table cascades
-- from vintilha.tenants, so a table cannot be forgotten by an application-side list. The runtime
-- keeps no DELETE on those tables: the cascade runs as their owner, and the only entry point is a
-- DELETE on vintilha.tenants, still bound by FORCE RLS to the tenant set in the transaction.
DO $$
DECLARE
  item record;
BEGIN
  FOR item IN
    SELECT c.conrelid::regclass AS relation, c.conname
    FROM pg_constraint c
    WHERE c.contype = 'f' AND c.confrelid = 'vintilha.tenants'::regclass
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', item.relation, item.conname);
  END LOOP;
  FOR item IN
    SELECT format('%I.%I', t.table_schema, t.table_name) AS relation, t.table_name AS name
    FROM information_schema.tables t
    JOIN information_schema.columns c
      ON c.table_schema = t.table_schema AND c.table_name = t.table_name
    WHERE t.table_schema = 'vintilha' AND t.table_type = 'BASE TABLE' AND c.column_name = 'tenant_id'
  LOOP
    EXECUTE format(
      'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (tenant_id) REFERENCES vintilha.tenants(id) ON DELETE CASCADE',
      item.relation,
      left(item.name, 48) || '_tenant_erasure'
    );
  END LOOP;
  -- Internal references keep refusing a partial delete at statement end. Only the erasure
  -- transaction defers them, because cascades reach sibling tables in no guaranteed order.
  FOR item IN
    SELECT c.conrelid::regclass AS relation, c.conname
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE c.contype = 'f' AND n.nspname = 'vintilha'
      AND c.confrelid <> 'vintilha.tenants'::regclass
  LOOP
    EXECUTE format(
      'ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE',
      item.relation,
      item.conname
    );
  END LOOP;
END $$;
GRANT DELETE ON vintilha.tenants TO vintilha_web;

-- 2. An access account can be removed, but never the platform's administrator.
CREATE FUNCTION vintilha_identity.protect_administrator() RETURNS trigger
  LANGUAGE plpgsql
  SET search_path = pg_catalog
AS $$
BEGIN
  IF OLD.role = 'administrator' THEN
    RAISE EXCEPTION 'The platform administrator cannot be deleted' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER protect_administrator
  BEFORE DELETE ON vintilha_identity.access_accounts
  FOR EACH ROW EXECUTE FUNCTION vintilha_identity.protect_administrator();
GRANT DELETE ON vintilha_identity.access_accounts TO vintilha_web;

-- 3. The trail outlives what it describes: after a deletion its rows keep the opaque identifiers,
-- with nothing left to resolve them to a person. The runtime still has only SELECT and INSERT.
ALTER TABLE vintilha_identity.audit_events
  DROP CONSTRAINT audit_events_actor_id_fkey,
  DROP CONSTRAINT audit_events_target_id_fkey,
  DROP CONSTRAINT audit_events_action_check;
ALTER TABLE vintilha_identity.audit_events
  ADD CONSTRAINT audit_events_action_check CHECK (action IN (
    'administrator.provisioned', 'participant.created', 'participant.updated',
    'participant.blocked', 'participant.reactivated', 'participant.password_reset',
    'participant.sessions_revoked', 'participant.deleted', 'password.changed', 'session.started'
  ));
CREATE INDEX audit_events_recent ON vintilha_identity.audit_events(occurred_at DESC, id DESC);
CREATE INDEX audit_events_target ON vintilha_identity.audit_events(target_id, occurred_at DESC);
CREATE INDEX audit_events_actor ON vintilha_identity.audit_events(actor_id, occurred_at DESC);
