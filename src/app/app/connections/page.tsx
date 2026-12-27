import { privatePage } from "@/entrypoints/application";
import { ConnectionsPageClient } from "@/modules/open-finance/components/connections-page-client";

export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ consent?: string }>;
}) {
  await privatePage();
  const { consent } = await searchParams;
  return (
    <ConnectionsPageClient
      key={consent ?? "connections"}
      selectedId={consent}
    />
  );
}
