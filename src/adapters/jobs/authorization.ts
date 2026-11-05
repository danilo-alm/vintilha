import type { Pool } from "pg";
import { sql } from "drizzle-orm";
import {
  ApplicationFailure,
  type AccessContext,
} from "@/modules/access/application/access";
import type { WorkerEligibility } from "@/modules/jobs/application/access";
import type { TenantTransaction } from "@/adapters/postgres/tenant-database";

export class PostgresWorkerEligibility implements WorkerEligibility {
  constructor(private readonly pool: Pool) {}
  async verify(context: AccessContext) {
    const { rows } = await this.pool.query(
      "SELECT vintilha_jobs.authorize($1::uuid, $2::uuid) AS allowed",
      [context.tenantId, context.actorId],
    );
    if (rows[0]?.allowed !== true) throw new ApplicationFailure("forbidden");
  }
  async hold(tx: TenantTransaction, context: AccessContext) {
    const result = await tx.execute(
      sql`SELECT vintilha_jobs.authorize(${context.tenantId}::uuid, ${context.actorId}::uuid) AS allowed`,
    );
    if (result.rows[0]?.allowed !== true)
      throw new ApplicationFailure("forbidden");
  }
  async targets(after = "00000000-0000-0000-0000-000000000000") {
    const { rows } = await this.pool.query<{
      tenant_id: string;
      actor_id: string;
    }>("SELECT * FROM vintilha_jobs.targets($1::uuid, 100)", [after]);
    return rows.map((row) => ({
      tenantId: row.tenant_id,
      actorId: row.actor_id,
    }));
  }
}
