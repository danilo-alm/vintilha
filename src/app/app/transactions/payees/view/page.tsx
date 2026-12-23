import { Suspense } from "react";
import { PayeeDetailClient } from "@/modules/transactions/components/payee-detail-client";
import { PayeeDetailSkeleton } from "@/modules/transactions/components/payee-detail-skeleton";

export default function PayeeDetailPage() {
  return (
    <Suspense fallback={<PayeeDetailSkeleton />}>
      <PayeeDetailClient />
    </Suspense>
  );
}
