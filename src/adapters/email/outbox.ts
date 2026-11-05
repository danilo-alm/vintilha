import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { PostgresDataKeys } from "@/adapters/postgres/data-keys";
import type {
  TenantDatabase,
  TenantTransaction,
} from "@/adapters/postgres/tenant-database";
import type { AccessContext } from "@/modules/access/application/access";
import type {
  EmailClaim,
  EmailOutbox,
  EmailState,
} from "@/modules/email/application/email";
import {
  emailLeaseSeconds,
  emailMaxAttempts,
} from "@/modules/email/domain/policy";
import {
  ProtectionFailure,
  type TenantKeyService,
} from "@/modules/protection/application/encryption";

const scope = (context: AccessContext, id: string) => ({
  tenantId: context.tenantId,
  entityId: id,
  version: 1,
  purpose: "email-content-v1",
});
const removeContent = (tx: TenantTransaction, id: string) =>
  tx.execute(
    sql`DELETE FROM vintilha.email_contents WHERE message_id=${id}::uuid`,
  );

/**
 * Every call runs under the tenant's RLS context and its authorization lock. Recipient, name and
 * parameters exist only sealed, in `email_contents`, and only while delivery can still need them.
 */
export class PostgresEmailOutbox implements EmailOutbox {
  constructor(
    private readonly database: TenantDatabase,
    private readonly keys: TenantKeyService,
  ) {}
  private cipher(tx: TenantTransaction, context: AccessContext) {
    return this.keys.cipher(
      context.tenantId,
      new PostgresDataKeys(tx, context.tenantId),
    );
  }
  async enqueue(
    context: AccessContext,
    message: { kind: string; idempotencyKey: string; content: string },
  ) {
    const hash = createHash("sha256")
      .update(JSON.stringify(["vintilha-email", 1, message.idempotencyKey]))
      .digest("hex");
    return this.database.run(context, "email:write", async (tx) => {
      const id = randomUUID();
      const inserted = await tx.execute(sql`
        INSERT INTO vintilha_jobs.email_messages(id, tenant_id, actor_id, kind, idempotency_hash)
        VALUES(${id}::uuid, ${context.tenantId}::uuid, ${context.actorId}::uuid, ${message.kind}, ${hash})
        ON CONFLICT(tenant_id, idempotency_hash) DO NOTHING RETURNING id`);
      if (!inserted.rows.length) {
        const { rows } = await tx.execute(sql`
          SELECT id, state FROM vintilha_jobs.email_messages
          WHERE tenant_id=${context.tenantId}::uuid AND idempotency_hash=${hash}`);
        return {
          id: String(rows[0]!.id),
          state: rows[0]!.state as EmailState,
          created: false,
        };
      }
      const envelope = await this.cipher(tx, context).seal(
        scope(context, id),
        Buffer.from(message.content, "utf8"),
      );
      await tx.execute(sql`
        INSERT INTO vintilha.email_contents(tenant_id, message_id, envelope)
        VALUES(${context.tenantId}::uuid, ${id}::uuid, ${envelope})`);
      return { id, state: "queued" as const, created: true };
    });
  }
  async claim(context: AccessContext, id: string) {
    return this.database.run(context, "email:write", async (tx) => {
      const attemptId = randomUUID();
      const { rows } = await tx.execute(sql`
        UPDATE vintilha_jobs.email_messages SET state='sending', attempts=attempts+1,
          attempt_id=${attemptId}::uuid, lease_until=now()+make_interval(secs => ${emailLeaseSeconds}),
          ambiguous = ambiguous OR state='sending', updated_at=now()
        WHERE tenant_id=${context.tenantId}::uuid AND id=${id}::uuid AND attempts < ${emailMaxAttempts}
          AND NOT (SELECT paused FROM vintilha_jobs.email_control)
          AND ((state IN ('queued','retrying') AND next_attempt_at <= now())
            OR (state='sending' AND lease_until < now()))
        RETURNING attempts, ambiguous`);
      if (!rows.length) return null;
      const stored = await tx.execute(
        sql`SELECT envelope FROM vintilha.email_contents WHERE message_id=${id}::uuid`,
      );
      let content = "";
      const envelope = stored.rows[0]?.envelope;
      if (typeof envelope === "string") {
        try {
          content = Buffer.from(
            await this.cipher(tx, context).open(scope(context, id), envelope),
          ).toString("utf8");
        } catch (error) {
          // Keys that are momentarily unavailable roll the claim back. Altered content stays empty
          // and the delivery closes the message as unreadable, without sending it.
          if (
            !(error instanceof ProtectionFailure) ||
            error.code === "unavailable"
          )
            throw error;
        }
      }
      return {
        id,
        attemptId,
        attempts: Number(rows[0]!.attempts),
        ambiguous: rows[0]!.ambiguous === true,
        content,
      };
    });
  }
  /** The attempt id guards every result: an attempt that lost its lease changes nothing. */
  async accept(
    context: AccessContext,
    claim: EmailClaim,
    providerMessageId: string | null,
  ) {
    await this.database.run(context, "email:write", async (tx) => {
      const { rows } = await tx.execute(sql`
        UPDATE vintilha_jobs.email_messages SET state='accepted', accepted_at=now(), updated_at=now(),
          provider_message_id=${providerMessageId}, last_error=NULL, lease_until=NULL
        WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.id}::uuid
          AND attempt_id=${claim.attemptId}::uuid AND state='sending' RETURNING id`);
      if (rows.length) await removeContent(tx, claim.id);
    });
  }
  async retry(
    context: AccessContext,
    claim: EmailClaim,
    outcome: { code: string; delaySeconds: number; ambiguous: boolean },
  ) {
    await this.database.run(context, "email:write", async (tx) => {
      await tx.execute(sql`
        UPDATE vintilha_jobs.email_messages SET state='retrying', last_error=${outcome.code},
          ambiguous=${outcome.ambiguous}, lease_until=NULL, updated_at=now(),
          next_attempt_at=now()+make_interval(secs => ${outcome.delaySeconds})
        WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.id}::uuid
          AND attempt_id=${claim.attemptId}::uuid AND state='sending'`);
    });
  }
  async fail(
    context: AccessContext,
    claim: EmailClaim,
    outcome: { code: string; retryable: boolean },
  ) {
    await this.database.run(context, "email:write", async (tx) => {
      const { rows } = await tx.execute(sql`
        UPDATE vintilha_jobs.email_messages SET state='failed', last_error=${outcome.code},
          retryable=${outcome.retryable}, lease_until=NULL, updated_at=now()
        WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.id}::uuid
          AND attempt_id=${claim.attemptId}::uuid AND state='sending' RETURNING id`);
      // Sealed content outlives a failure only while the operator may still repeat it.
      if (rows.length && !outcome.retryable) await removeContent(tx, claim.id);
    });
  }
}
