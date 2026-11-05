import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import { formatReportPdf } from "@/modules/reports/presentation/pdf-document";
import {
  reportCsv,
  type ReportDocument,
} from "@/modules/reports/application/reports";
import type { PdfDocument } from "@/modules/reports/application/reports";

export async function reportToPdf(
  document: ReportDocument,
  number: number,
): Promise<PdfDocument> {
  const t = await getTranslations("Reports");
  return formatReportPdf(document, number, await getLocale(), (key, values) =>
    t(key as never, values as never),
  );
}
export async function reportToCsv(document: ReportDocument) {
  const t = await getTranslations("Reports");
  return reportCsv(document, (key) => t(key as never));
}
export function fileResponse(
  body: Uint8Array | string,
  contentType: string,
  fileName: string,
  inline = false,
) {
  const safe = fileName.replace(/[^\w.\- ]/gu, "_");
  return new Response(typeof body === "string" ? body : Buffer.from(body), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
