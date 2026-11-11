import { OverviewPageClient } from "@/modules/overview/components/overview-page-client";
import Loading from "./loading";

export default async function PrivateHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  return <OverviewPageClient input={input} skeleton={<Loading />} />;
}
