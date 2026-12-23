import { formatMoney } from "@/lib/format-money";
import {
  hasLabel,
  type ReportDocument,
  type PdfDocument,
  type ReportSection,
} from "../application/reports";
import { budgetRowShares } from "../domain/shares";

const day = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00Z`),
  );
const money = (value: string, locale: string) =>
  formatMoney(value, locale)
    .replace(/\u00a0/gu, " ")
    // The document's built-in font has no U+2212.
    .replace("\u2212", "-");
const limits = (section: ReportSection) =>
  section.key === "budgets" ? budgetRowShares(section) : [];
/** Period, filters, currency, basis and generation date travel with the document (RF-12). */
export function formatReportPdf(
  document: ReportDocument,
  number: number,
  locale: string,
  t: (key: string, values?: Record<string, string | number>) => string,
): PdfDocument {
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
      rows: section.rows.map((row, rowIndex) =>
        row.map((cell, index) => {
          if (cell.value === null) return "-";
          const exceeded =
            section.columns[index] === "available"
              ? limits(section)[rowIndex]?.exceeded
              : null;
          if (exceeded) return `${money(exceeded, locale)} ${t("overLimit")}`;
          if (cell.kind === "money") return money(cell.value, locale);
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
