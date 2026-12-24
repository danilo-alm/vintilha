import type { Pool } from "pg";
import type { PostgresWorkerEligibility } from "@/adapters/jobs/authorization";
import { captureCommits } from "@/adapters/postgres/committed-changes";
import { PostgresSync } from "@/adapters/postgres/sync";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import type { AccessContext } from "@/modules/access/application/access";
import { WorkerAccess } from "@/modules/jobs/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { financialServices } from "./financial-services";

/** One execution of `notifications.refresh` for one owner, in the two steps its marks need. */
export function notificationRefresh(
  owner: AccessContext,
  pool: Pool,
  eligibility: PostgresWorkerEligibility,
  keys: TenantKeyService,
) {
  const access = new WorkerAccess(owner, "notifications.refresh", eligibility);
  const database = new TenantDatabase(pool, access, (tx, context) =>
    eligibility.hold(tx, context),
  );
  return {
    position: async () => {
      const capability = "notifications:read";
      return new PostgresSync(database, keys).position({
        context: await access.authorize(undefined, capability),
        capability,
      });
    },
    refresh: async () => {
      const { notifications } = financialServices(
        access,
        database,
        keys,
        undefined,
        { reads: "once" },
      );
      const { committed } = await captureCommits(() =>
        notifications.refresh(undefined),
      );
      return { cursor: committed.cursor, changes: committed.changes.length };
    },
  };
}
