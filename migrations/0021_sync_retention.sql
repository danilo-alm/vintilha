-- Change log retention (decided 12/11/2026: 90 days by default). A client whose cursor is older
-- than the oldest retained change receives `reset` and reloads the snapshot. The worker compacts
-- through this narrow function; runtime roles never receive DELETE on the log.
CREATE POLICY sync_maintenance ON vintilha.sync_changes
  TO vintilha_migrator USING (true) WITH CHECK (true);
CREATE FUNCTION vintilha_jobs.compact_sync_changes(retention_days integer, batch_size integer)
RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH picked AS (
    SELECT tenant_id, seq FROM vintilha.sync_changes
    WHERE changed_at < now() - make_interval(days => greatest($1, 1))
    ORDER BY changed_at LIMIT greatest(1, least($2, 10000))
  ), removed AS (
    DELETE FROM vintilha.sync_changes c USING picked p
    WHERE c.tenant_id = p.tenant_id AND c.seq = p.seq RETURNING 1
  ) SELECT count(*)::integer FROM removed
$$;
REVOKE ALL ON FUNCTION vintilha_jobs.compact_sync_changes(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION vintilha_jobs.compact_sync_changes(integer, integer) TO vintilha_worker;
