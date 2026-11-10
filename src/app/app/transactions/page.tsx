import { Suspense } from "react";
import { TransactionsPageClient } from "@/modules/transactions/components/transactions-page-client";
import { TransactionsPageSkeleton } from "@/modules/transactions/components/transactions-page-skeleton";

export default function TransactionsPage() {
  return (
    <Suspense fallback={<TransactionsPageSkeleton />}>
      <TransactionsPageClient />
    </Suspense>
  );
}
