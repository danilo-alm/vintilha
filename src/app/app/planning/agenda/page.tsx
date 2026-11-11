import { AgendaPageClient } from "@/modules/planning/components/agenda-page-client";
import Loading from "./loading";

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    month?: string;
    day?: string;
    from?: string;
    to?: string;
  }>;
}) {
  return <AgendaPageClient input={await searchParams} skeleton={<Loading />} />;
}
