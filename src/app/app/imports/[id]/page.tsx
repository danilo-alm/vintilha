import { ImportDetailClient } from "@/modules/imports/components/import-detail-client";

export default async function ImportBatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; fixed?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return (
    <ImportDetailClient
      id={id}
      requestedStatus={query.status}
      fixed={query.fixed}
    />
  );
}
