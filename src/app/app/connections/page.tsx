import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { PageHeader } from "@/components/ui/page-header";
import { ConnectionPanel } from "@/modules/open-finance/components/connection-panel";

export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ consent?: string }>;
}) {
  await privatePage();
  const query = await searchParams;
  const t = await getTranslations("Connections");
  return (
    <>
      <PageHeader
        back={{ href: "/app/accounts", label: t("back") }}
        title={t("title")}
        description={t("description")}
      />
      <ConnectionPanel
        key={query.consent ?? "connections"}
        selectedId={query.consent}
      />
    </>
  );
}
