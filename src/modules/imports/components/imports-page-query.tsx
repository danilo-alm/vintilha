"use client";

import { useImportsQuery } from "@/lib/private-query";
import { ImportsPageClient } from "./imports-page-client";

export function ImportsPageQuery() {
  const query = useImportsQuery();
  const retry = () => {
    void query.refetch();
  };

  return (
    <ImportsPageClient
      batches={query.data?.batches}
      accounts={query.data?.accounts}
      cards={query.data?.cards}
      loading={query.isPending}
      error={query.isError}
      onRetry={retry}
    />
  );
}
