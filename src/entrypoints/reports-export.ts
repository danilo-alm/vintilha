import "server-only";
import { getLocale, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/format-money";
import {
  hasLabel,
  reportCsv,
  type ReportDocument,
} from "@/modules/reports/application/reports";
import type { PdfDocument } from "@/modules/reports/application/reports";

const day = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00Z`),
  );
/** Period, filters, currency, basis and generation date travel with the document (RF-12). */
export async function reportToPdf(
  document: ReportDocument,
  number: number,
): Promise<PdfDocument> {
  const locale = await getLocale();
  const t = await getTranslations("Reports");
  return {
    title: `${t(`type_${document.type}` as never)} - ${t("versionNumber", { number })}`,
    meta: [
      `${t("period")}: ${day(document.from, locale)} - ${day(document.to, locale)}`,
      `${t("currency")}: ${document.currency}`,
      `${t("basis")}: ${t(`basisName_${document.basis}` as never)}`,
      `${t("accounts")}: ${document.accountNames.join(", ") || t("noAccounts")}`,
      `${t("generatedAt")}: ${new Intl.DateTimeFormat(locale, {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(document.generatedAt))}`,
      ...document.limitations.map(
        (item) =>
          `${t("limitationLabel")}: ${t(`limitation_${item}` as never)}`,
      ),
    ],
    sections: document.sections.map((section) => ({
      title: t(`section_${section.key}` as never),
      columns: section.columns.map((column) => t(`column_${column}` as never)),
      rows: section.rows.map((row) =>
        row.map((cell) => {
          if (cell.value === null) return "-";
          if (cell.kind === "money")
            return formatMoney(cell.value, locale).replace(/ /gu, " ");
          if (cell.kind === "date") return day(cell.value, locale);
          if (cell.kind === "text" && hasLabel(section.key))
            return t(`metric_${cell.value}` as never);
          return cell.value;
        }),
      ),
    })),
    footer: t("documentFooter"),
    emptyLabel: t("emptySection"),
  };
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
