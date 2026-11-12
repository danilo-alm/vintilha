import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { sql } from "drizzle-orm";
import type { AccessContext } from "@/modules/access/application/access";
import type { ObjectStorage } from "@/modules/attachments/application/attachments";
import {
  reportFileKey,
  type FileClaim,
  type PdfLocale,
  type ReportFile,
  type ReportFilesRepository,
} from "@/modules/reports/application/files";
import {
  recordSyncChange,
  type TenantDatabase,
  type TenantTransaction,
} from "./tenant-database";

/** Report files change outside the state store: each new row version enters the change log. */
const recordFile = (tx: TenantTransaction, row: Record<string, unknown>) =>
  recordSyncChange(tx, {
    collection: "reports.files",
    id: String(row.id),
    version: Number(row.version),
    op: "upsert",
  });

export const reportFileOf = (row: Record<string, unknown>): ReportFile => ({
  id: String(row.id),
  reportId: String(row.report_id),
  locale: row.locale as PdfLocale,
  status: row.status as ReportFile["status"],
  objectId: row.object_id ? String(row.object_id) : null,
  ...(typeof row.expires_at === "string"
    ? { expiresAt: new Date(row.expires_at).toISOString() }
    : {}),
});
const reset = sql`(report_files.status = 'failed' OR report_files.expires_at <= now())`;

export class PostgresReportFiles implements ReportFilesRepository {
  constructor(private readonly database: TenantDatabase) {}
  async request(context: AccessContext, reportId: string, locale: PdfLocale) {
    return this.database.run(context, "reports:write", async (tx) => {
      const { rows } = await tx.execute(sql`
        WITH previous AS (
          SELECT version FROM vintilha.report_files
          WHERE tenant_id=${context.tenantId}::uuid AND report_id=${reportId}::uuid AND locale=${locale} AND template_version=1
        )
        INSERT INTO vintilha.report_files(tenant_id, id, report_id, locale)
        VALUES(${context.tenantId}::uuid, ${randomUUID()}::uuid, ${reportId}::uuid, ${locale})
        ON CONFLICT(tenant_id, report_id, locale, template_version) DO UPDATE SET
          version = report_files.version + CASE WHEN ${reset} THEN 1 ELSE 0 END,
          status = CASE WHEN ${reset} THEN 'pending' ELSE report_files.status END,
          attempts = CASE WHEN ${reset} THEN 0 ELSE report_files.attempts END,
          object_id = CASE WHEN ${reset} THEN NULL ELSE report_files.object_id END,
          expires_at = CASE WHEN ${reset} THEN NULL ELSE report_files.expires_at END,
          completed_at = CASE WHEN ${reset} THEN NULL ELSE report_files.completed_at END
        RETURNING id, report_id, locale, status, object_id, expires_at, version, (SELECT version FROM previous) AS previous`);
      const row = rows[0]!;
      if (row.previous === null || Number(row.previous) !== Number(row.version))
        recordFile(tx, row);
      return reportFileOf(row);
    });
  }
  async find(context: AccessContext, reportId: string, locale: PdfLocale) {
    return this.database.run(context, "reports:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT id, report_id, locale, status, object_id, expires_at FROM vintilha.report_files WHERE tenant_id=${context.tenantId}::uuid AND report_id=${reportId}::uuid AND locale=${locale} AND template_version=1 AND (expires_at IS NULL OR expires_at > now())`,
      );
      return rows[0] ? reportFileOf(rows[0]) : null;
    });
  }
  async readyForNotifications(context: AccessContext) {
    return this.database.run(context, "notifications:read", async (tx) => {
      const { rows } = await tx.execute<{
        id: string;
        report_id: string;
        locale: PdfLocale;
        object_id: string;
        expires_at: string;
      }>(sql`
        SELECT id, report_id, locale, object_id, expires_at FROM vintilha.report_files
        WHERE tenant_id=${context.tenantId}::uuid AND status='ready' AND expires_at > now()
      `);
      return rows.map((row) => ({
        id: row.id,
        reportId: row.report_id,
        locale: row.locale,
        objectId: row.object_id,
        expiresAt: new Date(row.expires_at).toISOString(),
      }));
    });
  }
  async pending(context: AccessContext) {
    return this.database.run(context, "reports:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT id FROM vintilha.report_files WHERE tenant_id=${context.tenantId}::uuid AND ((status='pending' AND attempts < 3) OR (status='processing' AND lease_until < now())) ORDER BY created_at LIMIT 10`,
      );
      return rows.map((row) => String(row.id));
    });
  }
  async claim(context: AccessContext, id: string) {
    return this.database.run(context, "reports:write", async (tx) => {
      const attemptId = randomUUID();
      const { rows } =
        await tx.execute(sql`UPDATE vintilha.report_files SET status='processing', attempts=attempts+1, attempt_id=${attemptId}::uuid, lease_until=now()+interval '2 minutes', version=version+1
        WHERE tenant_id=${context.tenantId}::uuid AND id=${id}::uuid AND attempts < 3 AND (status='pending' OR (status='processing' AND lease_until < now()))
        RETURNING id, report_id, locale, status, object_id, version`);
      // Exhaustion caused by repeated process death must become a visible failure as well.
      if (!rows.length) {
        const failed = await tx.execute(
          sql`UPDATE vintilha.report_files SET status='failed', version=version+1 WHERE tenant_id=${context.tenantId}::uuid AND id=${id}::uuid AND status='processing' AND lease_until < now() AND attempts >= 3 RETURNING id, version`,
        );
        for (const row of failed.rows) recordFile(tx, row);
        return null;
      }
      recordFile(tx, rows[0]!);
      return { file: reportFileOf(rows[0]!), attemptId };
    });
  }
  async publish(
    context: AccessContext,
    claim: FileClaim,
    upload: () => Promise<void>,
  ) {
    return this.database.run(context, "reports:write", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT id FROM vintilha.report_files WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid AND attempt_id=${claim.attemptId}::uuid AND status='processing' AND lease_until > now() FOR UPDATE`,
      );
      if (!rows.length) return false;
      await upload();
      const published = await tx.execute(
        sql`UPDATE vintilha.report_files SET status='ready', object_id=${claim.attemptId}::uuid, completed_at=statement_timestamp(), lease_until=NULL, version=version+1 WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid AND attempt_id=${claim.attemptId}::uuid RETURNING id, version`,
      );
      for (const row of published.rows) recordFile(tx, row);
      return true;
    });
  }
  async fail(context: AccessContext, claim: FileClaim) {
    await this.database.run(context, "reports:write", async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      const { rows } =
        await tx.execute(sql`UPDATE vintilha.report_files SET status=CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END, lease_until=NULL, version=version+1
        WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid AND attempt_id=${claim.attemptId}::uuid AND status='processing'
        RETURNING id, version`);
      for (const row of rows) recordFile(tx, row);
    });
  }
  async recoverPublication(
    context: AccessContext,
    claim: FileClaim,
    discard: () => Promise<void>,
  ) {
    return this.database.run(context, "reports:write", async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      const { rows } = await tx.execute(
        sql`SELECT status,object_id FROM vintilha.report_files WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid FOR UPDATE`,
      );
      if (!rows.length) return false;
      if (rows[0]!.status === "ready" && rows[0]!.object_id === claim.attemptId)
        return true;
      await discard();
      return false;
    });
  }
}

// Only expired coordinates are visible to the worker, including for blocked accounts.
// Delete the exact attempt before acknowledging it, so retries cannot erase a replacement.
export async function purgeExpiredReportObjects(
  pool: Pool,
  storage: Pick<ObjectStorage, "delete">,
) {
  const { rows } = await pool.query<{
    tenant_id: string;
    file_id: string;
    object_id: string;
  }>(`
    SELECT tenant_id, file_id, object_id FROM vintilha_jobs.expiring_report_objects
    ORDER BY expires_at LIMIT 10
  `);
  const results = await Promise.allSettled(
    rows.map(async ({ tenant_id, file_id, object_id }) => {
      await storage.delete(
        reportFileKey({ tenantId: tenant_id }, file_id, object_id),
      );
      await pool.query(
        "DELETE FROM vintilha_jobs.expiring_report_objects WHERE tenant_id=$1 AND file_id=$2 AND object_id=$3",
        [tenant_id, file_id, object_id],
      );
    }),
  );
  if (results.some((result) => result.status === "rejected"))
    throw new Error("Report cleanup incomplete");
}
