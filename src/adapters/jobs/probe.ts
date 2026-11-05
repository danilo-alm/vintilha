import type { Pool } from "pg";
import type {
  ServiceCheck,
  ServiceProbe,
} from "@/modules/administration/application/platform";

export async function workerInstanceHealthy(pool: Pool, instanceId: string) {
  const { rows } = await pool.query(
    `SELECT vintilha_jobs.healthy() AND EXISTS(
    SELECT 1 FROM vintilha_jobs.instances WHERE id=$1::uuid AND heartbeat_at>now()-interval '90 seconds'
      AND dispatched_at>now()-interval '3 minutes' AND failure IS NULL) AS healthy`,
    [instanceId],
  );
  return rows[0]?.healthy === true;
}

/** A DB connection alone never proves that tasks are being consumed. */
export class JobQueueProbe implements ServiceProbe {
  constructor(private readonly pool: Pool) {}
  async check(): Promise<ServiceCheck> {
    const started = Date.now();
    const base = {
      id: "job-queue" as const,
      group: "infrastructure" as const,
      provider: "pg-boss",
      configuration: [],
    };
    try {
      const { rows } = await this.pool.query(
        "SELECT vintilha_jobs.healthy() AS healthy",
      );
      return {
        ...base,
        state: rows[0]?.healthy === true ? "operational" : "unavailable",
        latencyMs: Date.now() - started,
        failure: rows[0]?.healthy === true ? null : "failed",
      };
    } catch {
      return {
        ...base,
        state: "unavailable",
        latencyMs: Date.now() - started,
        failure: "unreachable",
      };
    }
  }
}
