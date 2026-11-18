import { ReconciliationsPageClient } from "@/modules/reconciliation/components/reconciliations-page-client";
import Loading from "./loading";

export default async function ReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; accountId?: string }>;
}) {
  const { status, accountId } = await searchParams;
  return (
    <ReconciliationsPageClient
      input={{ status, accountId }}
      skeleton={<Loading />}
    />
  );
}
