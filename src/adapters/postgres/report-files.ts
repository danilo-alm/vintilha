import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { AccessContext } from "@/modules/access/application/access";
import type {
  FileClaim,
  PdfLocale,
  ReportFile,
  ReportFilesRepository,
} from "@/modules/reports/application/files";
import type { TenantDatabase } from "./tenant-database";

const file = (row: Record<string, unknown>): ReportFile => ({
  id: String(row.id),
  reportId: String(row.report_id),
  locale: row.locale as PdfLocale,
  status: row.status as ReportFile["status"],
  objectId: row.object_id ? String(row.object_id) : null,
});
export class PostgresReportFiles implements ReportFilesRepository {
  constructor(private readonly database: TenantDatabase) {}
  async request(context: AccessContext, reportId: string, locale: PdfLocale) {
    return this.database.run(context, "reports:write", async (tx) => {
      const { rows } = await tx.execute(sql`
        INSERT INTO vintilha.report_files(tenant_id, id, report_id, locale)
        VALUES(${context.tenantId}::uuid, ${randomUUID()}::uuid, ${reportId}::uuid, ${locale})
        ON CONFLICT(tenant_id, report_id, locale, template_version) DO UPDATE SET
          status = CASE WHEN report_files.status = 'failed' THEN 'pending' ELSE report_files.status END,
          attempts = CASE WHEN report_files.status = 'failed' THEN 0 ELSE report_files.attempts END
        RETURNING id, report_id, locale, status, object_id`);
      return file(rows[0]!);
    });
  }
  async find(context: AccessContext, reportId: string, locale: PdfLocale) {
    return this.database.run(context, "reports:read", async (tx) => {
      const { rows } = await tx.execute(
        sql`SELECT id, report_id, locale, status, object_id FROM vintilha.report_files WHERE tenant_id=${context.tenantId}::uuid AND report_id=${reportId}::uuid AND locale=${locale} AND template_version=1`,
      );
      return rows[0] ? file(rows[0]) : null;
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
        await tx.execute(sql`UPDATE vintilha.report_files SET status='processing', attempts=attempts+1, attempt_id=${attemptId}::uuid, lease_until=now()+interval '2 minutes'
        WHERE tenant_id=${context.tenantId}::uuid AND id=${id}::uuid AND attempts < 3 AND (status='pending' OR (status='processing' AND lease_until < now()))
        RETURNING id, report_id, locale, status, object_id`);
      // Exhaustion caused by repeated process death must become a visible failure as well.
      if (!rows.length) {
        await tx.execute(
          sql`UPDATE vintilha.report_files SET status='failed' WHERE tenant_id=${context.tenantId}::uuid AND id=${id}::uuid AND status='processing' AND lease_until < now() AND attempts >= 3`,
        );
        return null;
      }
      return { file: file(rows[0]!), attemptId };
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
      await tx.execute(
        sql`UPDATE vintilha.report_files SET status='ready', object_id=${claim.attemptId}::uuid, completed_at=now(), lease_until=NULL WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid AND attempt_id=${claim.attemptId}::uuid`,
      );
      return true;
    });
  }
  async fail(context: AccessContext, claim: FileClaim) {
    await this.database.run(context, "reports:write", async (tx) => {
      await tx.execute(sql`SET LOCAL lock_timeout = '5s'`);
      await tx.execute(sql`UPDATE vintilha.report_files SET status=CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END, lease_until=NULL
        WHERE tenant_id=${context.tenantId}::uuid AND id=${claim.file.id}::uuid AND attempt_id=${claim.attemptId}::uuid AND status='processing'`);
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
