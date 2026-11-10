import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type {
  ObjectCipher,
  ObjectStorage,
} from "@/modules/attachments/application/attachments";
import type {
  PdfDocument,
  PdfRenderer,
  ReportVersion,
  Reports,
} from "./reports";

export const pdfLocale = z.enum(["pt-BR", "en"]);
export type PdfLocale = z.infer<typeof pdfLocale>;
export interface ReportFile {
  id: string;
  reportId: string;
  locale: PdfLocale;
  status: "pending" | "processing" | "ready" | "failed";
  /** The winning upload attempt, published atomically with ready. */
  objectId: string | null;
  expiresAt?: string;
}
export interface FileClaim {
  file: ReportFile;
  attemptId: string;
}
export interface ReportFilesRepository {
  request(
    context: AccessContext,
    reportId: string,
    locale: PdfLocale,
  ): Promise<ReportFile>;
  find(
    context: AccessContext,
    reportId: string,
    locale: PdfLocale,
  ): Promise<ReportFile | null>;
  pending(context: AccessContext): Promise<string[]>;
  claim(context: AccessContext, id: string): Promise<FileClaim | null>;
  publish(
    context: AccessContext,
    claim: FileClaim,
    upload: () => Promise<void>,
  ): Promise<boolean>;
  fail(context: AccessContext, claim: FileClaim): Promise<void>;
  /** Resolves an ambiguous commit under the publication lock before deleting this attempt. */
  recoverPublication(
    context: AccessContext,
    claim: FileClaim,
    discard: () => Promise<void>,
  ): Promise<boolean>;
}
export const reportFileKey = (
  context: Pick<AccessContext, "tenantId">,
  id: string,
  objectId: string,
) => `tenants/${context.tenantId}/reports/${id}/${objectId}`;

/** Persistent requests double as an outbox: the worker rediscovers pending files after any crash. */
export class ReportFiles {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: ReportFilesRepository,
    private readonly reports: Pick<Reports, "version">,
    private readonly storage: ObjectStorage | null,
    private readonly cipher: ObjectCipher,
    private readonly renderer?: PdfRenderer,
    private readonly format?: (
      version: ReportVersion,
      locale: PdfLocale,
    ) => PdfDocument,
  ) {}
  private available() {
    if (!this.storage) throw new ApplicationFailure("serviceUnavailable");
    return this.storage;
  }
  private locale(value: unknown) {
    const parsed = pdfLocale.safeParse(value);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return parsed.data;
  }
  async request(session: string | undefined, reportId: string, input: unknown) {
    const context = await this.access.authorize(session, "reports:write");
    this.available();
    const parsed = z.object({ locale: pdfLocale }).strict().safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.reports.version(session, reportId);
    return this.repository.request(context, reportId, parsed.data.locale);
  }
  async status(session: string | undefined, reportId: string, locale: unknown) {
    const context = await this.access.authorize(session, "reports:read");
    const language = this.locale(locale);
    await this.reports.version(session, reportId);
    return (
      (await this.repository.find(context, reportId, language)) ?? {
        id: null,
        status: "missing" as const,
      }
    );
  }
  async download(
    session: string | undefined,
    reportId: string,
    locale: unknown,
  ) {
    const context = await this.access.authorize(session, "reports:read");
    const storage = this.available();
    const language = this.locale(locale);
    const version = await this.reports.version(session, reportId);
    const file = await this.repository.find(context, reportId, language);
    if (!file || file.status !== "ready" || !file.objectId)
      throw new ApplicationFailure("conflict");
    const sealed = await storage.get(
      reportFileKey(context, file.id, file.objectId),
    );
    const bytes = await this.cipher.open(context, file.id, sealed);
    return {
      bytes,
      name: `vintilha-${version.type}-${version.from}-v${version.number}-${language}.pdf`,
    };
  }
  async pending() {
    const context = await this.access.authorize(undefined, "reports:read");
    return this.repository.pending(context);
  }
  async generate(id: string) {
    const context = await this.access.authorize(undefined, "reports:write");
    const storage = this.available();
    if (!this.renderer || !this.format)
      throw new ApplicationFailure("serviceUnavailable");
    const claim = await this.repository.claim(context, id);
    if (!claim) return;
    // Cleanup of an old attempt can never delete or overwrite a newer winning object.
    const key = reportFileKey(context, id, claim.attemptId);
    try {
      const version = await this.reports.version(
        undefined,
        claim.file.reportId,
      );
      const bytes = await this.renderer.render(
        this.format(version, claim.file.locale),
      );
      const sealed = await this.cipher.seal(context, id, bytes);
      const published = await this.repository.publish(
        context,
        claim,
        async () => {
          await storage.put(key, sealed, "application/octet-stream");
        },
      );
      if (!published) return;
    } catch {
      // COMMIT may have succeeded even if its acknowledgement was lost. Reconcile under the
      // row lock; when the outcome cannot be established, retain ciphertext for safe recovery.
      try {
        if (
          await this.repository.recoverPublication(context, claim, () =>
            storage.delete(key),
          )
        )
          return;
      } catch {
        /* Revocation or an unavailable DB must never cause deletion of a winner. */
      }
      await this.repository.fail(context, claim).catch(() => {});
      throw new Error("Report generation failed");
    }
  }
}
