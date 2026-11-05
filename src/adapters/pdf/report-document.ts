import { createTranslator } from "next-intl";
import pt from "@/messages/pt-BR.json";
import en from "@/messages/en.json";
import { formatReportPdf } from "@/modules/reports/presentation/pdf-document";
import type { PdfLocale } from "@/modules/reports/application/files";
import type { ReportVersion } from "@/modules/reports/application/reports";

export function formatWorkerPdf(version: ReportVersion, locale: PdfLocale) {
  const t = createTranslator({
    locale,
    messages: locale === "en" ? en : pt,
    namespace: "Reports",
  });
  return formatReportPdf(
    version.document,
    version.number,
    locale,
    (key, values) => t(key as never, values as never),
  );
}
