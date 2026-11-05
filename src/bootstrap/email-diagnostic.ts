import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { emailRequests } from "./email";
import { encryptionApplication } from "./encryption";
import { databaseConfiguration } from "./runtime-config";
import { PostgresWorkerEligibility } from "@/adapters/jobs/authorization";
import { TenantDatabase } from "@/adapters/postgres/tenant-database";
import { WorkerAccess } from "@/modules/jobs/application/access";

const input = z
  .object({
    to: z.email().max(254),
    locale: z.enum(["pt-BR", "en"]).default("pt-BR"),
  })
  .strict();
export function diagnosticInput(raw: string) {
  try {
    return input.parse(JSON.parse(raw));
  } catch {
    // The rejected text may be an address: name the expected shape, never echo it.
    throw new Error('Expected JSON: {"to":"<address>","locale":"pt-BR|en"}');
  }
}

/**
 * Operator's delivery test, run by hand inside the worker container. Enqueues the generic
 * `diagnostic` template in the first eligible space and prints only the message id. No product flow
 * calls this, and it refuses production just as the worker does.
 */
export async function requestDiagnostic(raw: string, env = process.env) {
  if (env.NODE_ENV === "production" || env.VINTILHA_APP_ENABLED !== "true")
    throw new Error("Private worker unavailable");
  const { to, locale } = diagnosticInput(raw);
  const { connectionString } = databaseConfiguration("worker", env);
  const tasks = new Pool({ connectionString, max: 2 });
  const operational = new Pool({ connectionString, max: 1 });
  const { emailKeys, keys } = await encryptionApplication(env);
  try {
    const eligibility = new PostgresWorkerEligibility(operational);
    const [owner] = await eligibility.targets();
    if (!owner) throw new Error("No eligible participant to scope the message");
    const access = new WorkerAccess(owner, "email.send", eligibility);
    const database = new TenantDatabase(tasks, access, (tx, context) =>
      eligibility.hold(tx, context),
    );
    const { id } = await emailRequests(access, database, emailKeys).request(
      undefined,
      {
        template: "diagnostic",
        locale,
        to: { address: to },
        params: {},
        idempotencyKey: randomUUID(),
      },
    );
    return id;
  } finally {
    await Promise.all([tasks.end(), operational.end()]);
    emailKeys.clear();
    if ("destroy" in keys) keys.destroy();
  }
}
