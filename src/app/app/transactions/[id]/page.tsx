import { EntryDetailClient } from "@/modules/transactions/components/entry-detail-client";
import { pageQuery } from "@/modules/transactions/presentation/filters-query";

export default async function EntryDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  return <EntryDetailClient id={id} backQuery={pageQuery(search).toString()} />;
}
