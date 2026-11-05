import type { Pool, PoolClient } from "pg";
import type {
  ServiceCheck,
  ServiceProbe,
} from "@/modules/administration/application/platform";
import type { EmailPanel } from "@/modules/email/application/panel";
import type { EmailErrorCode } from "@/modules/email/domain/policy";
import type { EmailState } from "@/modules/email/application/email";

type Queryable = Pick<Pool | PoolClient, "query">;
/** The worker reports every five minutes: silence for this long means nobody is checking. */
const staleAfterMs = 15 * 60_000;
const historySize = 20;

interface ProviderRow {
  provider: string;
  state: "operational" | "not-configured" | "failed";
  sender_address: string | null;
  sender_verified: boolean | null;
  domain_verified: boolean | null;
  configuration: { name: string; present: boolean }[];
  checked_at: Date;
}
async function providerState(db: Queryable, now: number) {
  const { rows } = await db.query<ProviderRow>(
    "SELECT provider,state,sender_address,sender_verified,domain_verified,configuration,checked_at FROM vintilha_jobs.email_provider_state",
  );
  const row = rows[0];
  // Reachable database, silent worker: what the provider would say now is simply unknown.
  if (!row || now - row.checked_at.getTime() > staleAfterMs)
    return {
      state: "unavailable" as const,
      name: row?.provider ?? "Brevo",
      failure: "unreachable" as const,
      checkedAt: row?.checked_at.toISOString() ?? null,
      senderAddress: null,
      senderVerified: null,
      domainVerified: null,
      configuration: row?.configuration ?? [],
    };
  return {
    state:
      row.state === "operational"
        ? ("operational" as const)
        : row.state === "failed"
          ? ("unavailable" as const)
          : ("notConfigured" as const),
    name: row.provider,
    failure: row.state === "failed" ? ("failed" as const) : null,
    checkedAt: row.checked_at.toISOString(),
    senderAddress: row.sender_address,
    senderVerified: row.sender_verified,
    domainVerified: row.domain_verified,
    configuration: row.configuration,
  };
}

/** Reads only the columns granted to the web role; a wider query would be refused by the database. */
export async function readEmailPanel(
  db: Queryable,
  now = Date.now(),
): Promise<EmailPanel> {
  // One at a time: `db` may be a single client inside a transaction, which runs queries in series.
  const provider = await providerState(db, now);
  const control = await db.query<{
    paused: boolean;
    changed_at: Date | null;
  }>("SELECT paused,changed_at FROM vintilha_jobs.email_control");
  const totals = await db.query<{
    requested: number;
    accepted: number;
    failed: number;
    pending: number;
    retries: number;
    repeatable: number;
    last_accepted: Date | null;
  }>(`SELECT count(*)::int AS requested,
          count(*) FILTER (WHERE state='accepted')::int AS accepted,
          count(*) FILTER (WHERE state='failed')::int AS failed,
          count(*) FILTER (WHERE state IN ('queued','sending','retrying'))::int AS pending,
          coalesce(sum(greatest(attempts-1,0)),0)::int AS retries,
          count(*) FILTER (WHERE state='failed' AND retryable)::int AS repeatable,
          max(accepted_at) AS last_accepted
        FROM vintilha_jobs.email_messages`);
  const recent = await db.query<{
    id: string;
    kind: string;
    state: EmailState;
    attempts: number;
    last_error: EmailErrorCode | null;
    requested_at: Date;
    updated_at: Date;
  }>(
    `SELECT id,kind,state,attempts,last_error,requested_at,updated_at FROM vintilha_jobs.email_messages
       ORDER BY requested_at DESC,id DESC LIMIT ${historySize}`,
  );
  const paused = control.rows[0]?.paused === true;
  const total = totals.rows[0]!;
  return {
    checkedAt: new Date(now).toISOString(),
    paused,
    pausedSince: paused
      ? (control.rows[0]?.changed_at?.toISOString() ?? null)
      : null,
    provider,
    totals: {
      requested: total.requested,
      accepted: total.accepted,
      failed: total.failed,
      pending: total.pending,
      retries: total.retries,
    },
    lastAcceptedAt: total.last_accepted?.toISOString() ?? null,
    repeatableFailures: total.repeatable,
    recent: recent.rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      state: row.state,
      attempts: row.attempts,
      error: row.last_error,
      requestedAt: row.requested_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    })),
  };
}

/** The web cannot ask the provider: it holds no key. It reports what the worker last published. */
export class EmailServiceProbe implements ServiceProbe {
  constructor(private readonly pool: Pool) {}
  async check(): Promise<ServiceCheck> {
    const base = { id: "email", group: "external", latencyMs: null } as const;
    try {
      const provider = await providerState(this.pool, Date.now());
      return {
        ...base,
        state: provider.state,
        provider: provider.name,
        failure: provider.failure,
        configuration: provider.configuration,
      };
    } catch {
      return {
        ...base,
        state: "unavailable",
        provider: "Brevo",
        failure: "unreachable",
        configuration: [],
      };
    }
  }
}
