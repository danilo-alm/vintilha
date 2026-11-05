import type { Pool } from "pg";
import type {
  DueEmail,
  EmailOperations,
  EmailProviderReport,
} from "@/modules/email/application/email";
import {
  emailContentRetentionDays,
  emailHistoryRetentionDays,
  emailMaxAttempts,
  emailMaxPendingHours,
} from "@/modules/email/domain/policy";

const batch = 100;

/** The worker's cross-space view. Selects no content, and no recipient exists to be selected. */
export class PostgresEmailOperations implements EmailOperations {
  constructor(private readonly pool: Pool) {}
  async publish(report: EmailProviderReport) {
    await this.pool.query(
      `INSERT INTO vintilha_jobs.email_provider_state
         (id, provider, state, sender_address, sender_verified, domain_verified, configuration, checked_at)
       VALUES(true,$1,$2,$3,$4,$5,$6::jsonb,now())
       ON CONFLICT(id) DO UPDATE SET provider=EXCLUDED.provider, state=EXCLUDED.state,
         sender_address=EXCLUDED.sender_address, sender_verified=EXCLUDED.sender_verified,
         domain_verified=EXCLUDED.domain_verified, configuration=EXCLUDED.configuration, checked_at=now()`,
      [
        report.provider,
        report.state,
        report.sender?.address ?? null,
        report.sender?.senderVerified ?? null,
        report.sender?.domainVerified ?? null,
        JSON.stringify(report.configuration),
      ],
    );
  }
  /** Sealed content is under RLS, so each closure scopes one transaction to the row's own tenant. */
  private async close(
    row: { id: string; tenant_id: string },
    change: string,
    values: readonly unknown[] = [],
  ) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('vintilha.tenant_id',$1,true)", [
        row.tenant_id,
      ]);
      await client.query(
        "DELETE FROM vintilha.email_contents WHERE message_id=$1::uuid",
        [row.id],
      );
      await client.query(
        `UPDATE vintilha_jobs.email_messages SET ${change}, lease_until=NULL WHERE id=$1::uuid`,
        [row.id, ...values],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  async sweep() {
    const stale = await this.pool.query<{ id: string; tenant_id: string }>(
      `SELECT id, tenant_id FROM vintilha_jobs.email_messages
       WHERE state IN ('queued','retrying') AND requested_at < now()-make_interval(hours => $1)
       ORDER BY requested_at LIMIT ${batch}`,
      [emailMaxPendingHours],
    );
    for (const row of stale.rows)
      await this.close(
        row,
        "state='failed', last_error='expired', retryable=false, updated_at=now()",
      );
    // Died mid-attempt every time. It may have been accepted, so it can never be repeated by hand.
    const interrupted = await this.pool.query<{
      id: string;
      tenant_id: string;
    }>(
      `SELECT id, tenant_id FROM vintilha_jobs.email_messages
       WHERE state='sending' AND lease_until < now() AND attempts >= $1 LIMIT ${batch}`,
      [emailMaxAttempts],
    );
    for (const row of interrupted.rows)
      await this.close(
        row,
        "state='failed', last_error='interrupted', retryable=false, ambiguous=true, updated_at=now()",
      );
    const repeatable = await this.pool.query<{ id: string; tenant_id: string }>(
      `SELECT id, tenant_id FROM vintilha_jobs.email_messages
       WHERE state='failed' AND retryable AND updated_at < now()-make_interval(days => $1) LIMIT ${batch}`,
      [emailContentRetentionDays],
    );
    for (const row of repeatable.rows) await this.close(row, "retryable=false");
    // Only rows whose content is already gone: every closure above, and each outcome, removed it.
    await this.pool.query(
      `DELETE FROM vintilha_jobs.email_messages WHERE id IN (
         SELECT id FROM vintilha_jobs.email_messages
         WHERE state IN ('accepted','failed') AND NOT retryable AND updated_at < now()-make_interval(days => $1) LIMIT ${batch})`,
      [emailHistoryRetentionDays],
    );
  }
  async due(): Promise<DueEmail[]> {
    const { rows } = await this.pool.query<{
      id: string;
      tenant_id: string;
      actor_id: string;
      attempts: number;
    }>(
      `SELECT m.id, m.tenant_id, m.actor_id, m.attempts FROM vintilha_jobs.email_messages m
       WHERE NOT (SELECT paused FROM vintilha_jobs.email_control) AND m.attempts < $1
         AND ((m.state IN ('queued','retrying') AND m.next_attempt_at <= now())
           OR (m.state='sending' AND m.lease_until < now()))
       ORDER BY m.next_attempt_at LIMIT 50`,
      [emailMaxAttempts],
    );
    return rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      actorId: row.actor_id,
      attempts: row.attempts,
    }));
  }
}
