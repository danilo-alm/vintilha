import { ReportDetailClient } from "@/modules/reports/components/report-detail-client";
import Loading from "./loading";

export default async function ReportVersionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pdfLocale?: string | string[] }>;
}) {
  const [{ id }, { pdfLocale }] = await Promise.all([params, searchParams]);
  const fileLocale =
    pdfLocale === "en" || pdfLocale === "pt-BR" ? pdfLocale : undefined;
  return (
    <ReportDetailClient
      id={id}
      fileLocale={fileLocale}
      skeleton={<Loading />}
    />
  );
}
