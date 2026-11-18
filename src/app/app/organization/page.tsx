import { OrganizationPageClient } from "@/modules/transactions/components/organization-page-client";
import { pageQuery } from "@/modules/transactions/presentation/filters-query";
import Loading from "./loading";

export default async function LabelsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <OrganizationPageClient
      initialTab={
        pageQuery(await searchParams).get("tab") === "rules"
          ? "rules"
          : undefined
      }
      skeleton={<Loading />}
    />
  );
}
