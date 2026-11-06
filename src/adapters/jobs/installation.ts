import { PgBoss } from "pg-boss";
import type { Pool } from "pg";
import { taskTypes } from "@/modules/jobs/application/access";

/** Operational migration entry only. Never imported by the web or worker composition. */
export async function installJobQueue(pool: Pool) {
  const boss = new PgBoss({
    db: { executeSql: (text, values) => pool.query(text, values) },
    schema: "vintilha_queue",
    supervise: false,
    schedule: false,
    registerInstance: false,
    reindex: false,
    persistWarnings: false,
  });
  boss.on("error", () => {});
  try {
    await boss.start();
    for (const name of taskTypes) {
      await boss.createQueue(name, {
        // E-mail attempts and backoff live in its outbox: a second retry layer here could resend
        // without the row knowing. A crashed attempt returns through lease expiry and discovery.
        retryLimit: name === "email.send" ? 0 : 2,
        retryDelay: 10,
        retryBackoff: true,
        expireInSeconds: 90,
        retentionSeconds: 86400,
        deleteAfterSeconds: 7 * 86400,
        heartbeatSeconds: 30,
      });
    }
    await pool.query(`REVOKE ALL ON SCHEMA vintilha_queue FROM PUBLIC;
      REVOKE ALL ON ALL TABLES IN SCHEMA vintilha_queue FROM PUBLIC;
      REVOKE ALL ON ALL FUNCTIONS IN SCHEMA vintilha_queue FROM PUBLIC;
      GRANT USAGE ON SCHEMA vintilha_queue TO vintilha_worker;
      GRANT SELECT ON ALL TABLES IN SCHEMA vintilha_queue TO vintilha_worker;
      GRANT INSERT, UPDATE, DELETE ON vintilha_queue.job, vintilha_queue.job_common TO vintilha_worker;
      GRANT DELETE ON vintilha_queue.job_dependency TO vintilha_worker;
      GRANT DELETE ON vintilha_queue.instance TO vintilha_worker;
      GRANT UPDATE(id) ON vintilha_queue.instance TO vintilha_worker;
      GRANT UPDATE ON vintilha_queue.queue TO vintilha_worker;
      GRANT UPDATE(flow_on, monitor_backoff_on) ON vintilha_queue.version TO vintilha_worker;
      GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA vintilha_queue TO vintilha_worker`);
    await pool.query(`CREATE OR REPLACE FUNCTION vintilha_jobs.healthy() RETURNS boolean
      LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
      SELECT EXISTS(SELECT 1 FROM vintilha_jobs.instances WHERE heartbeat_at>now()-interval '90 seconds'
        AND dispatched_at>now()-interval '3 minutes' AND failure IS NULL)
        AND NOT EXISTS(SELECT 1 FROM vintilha_queue.job WHERE
          (state IN ('created','retry') AND start_after < now()-interval '3 minutes')
          OR (state='active' AND started_on < now()-interval '3 minutes')
          OR (state='failed' AND completed_on > now()-interval '3 minutes'))
      $$;
      REVOKE ALL ON FUNCTION vintilha_jobs.healthy() FROM PUBLIC;
      GRANT EXECUTE ON FUNCTION vintilha_jobs.healthy() TO vintilha_web,vintilha_worker`);
  } finally {
    await boss.stop();
  }
}
