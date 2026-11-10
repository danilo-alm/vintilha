import { Suspense } from "react";
import { AccountsPageClient } from "@/modules/accounts/components/accounts-page-client";
import { AccountsPageSkeleton } from "@/modules/accounts/components/accounts-page-skeleton";

export default function AccountsPage() {
  return (
    <Suspense fallback={<AccountsPageSkeleton />}>
      <AccountsPageClient />
    </Suspense>
  );
}
