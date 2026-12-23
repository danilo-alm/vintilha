import { Suspense } from "react";
import { PayeesPageClient } from "@/modules/transactions/components/payees-page-client";
import { PayeesPageSkeleton } from "@/modules/transactions/components/payees-page-skeleton";

export default function PayeesPage() {
  return (
    <Suspense fallback={<PayeesPageSkeleton />}>
      <PayeesPageClient />
    </Suspense>
  );
}
