"use client";

import { useImportsPage } from "@/lib/entity-selectors";
import { ImportsPageClient } from "./imports-page-client";

export function ImportsPageQuery() {
  const query = useImportsPage();
  return (
    <ImportsPageClient
      batches={query.data?.batches}
      accounts={query.data?.accounts}
      cards={query.data?.cards}
      loading={!query.data && !query.error}
      error={!!query.error}
      onRetry={query.retry}
    />
  );
}
