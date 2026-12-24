-- Only Polp consents were created by this service and can be revoked by it. A Pluggy item belongs to
-- the person's own Pluggy account: erasing the space leaves nothing to undo at the provider.
CREATE OR REPLACE FUNCTION vintilha_jobs.finance_record_revocation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.data->>'status' <> 'revoked' AND coalesce(OLD.data->>'provider','polp') = 'polp' THEN
    INSERT INTO vintilha_jobs.finance_revocations(id,external_id,mode)
      VALUES(OLD.id,OLD.data->>'externalId',OLD.data->>'mode') ON CONFLICT DO NOTHING;
  END IF;
  RETURN OLD;
END $$;
