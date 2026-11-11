import { ReconciliationDetailClient } from "@/modules/reconciliation/components/reconciliation-detail-client";
import Loading from "./loading";

export default async function ReconciliationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReconciliationDetailClient id={id} skeleton={<Loading />} />;
}
