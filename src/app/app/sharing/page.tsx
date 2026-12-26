import { SharingPageClient } from "@/modules/sharing/components/sharing-page-client";
import Loading from "./loading";

export default async function SharingPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string; split?: string }>;
}) {
  const { person, split } = await searchParams;
  return (
    <SharingPageClient
      requestedPerson={typeof person === "string" ? person : null}
      splitId={typeof split === "string" ? split : null}
      skeleton={<Loading />}
    />
  );
}
