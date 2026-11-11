import { EnvelopesPageClient } from "@/modules/planning/components/envelopes-page-client";
import Loading from "./loading";

export default async function EnvelopesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  return (
    <EnvelopesPageClient input={await searchParams} skeleton={<Loading />} />
  );
}
