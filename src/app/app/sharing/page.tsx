import { SharingPageClient } from "@/modules/sharing/components/sharing-page-client";
import Loading from "./loading";

export default async function SharingPage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string }>;
}) {
  const { person } = await searchParams;
  return (
    <SharingPageClient
      requestedPerson={typeof person === "string" ? person : null}
      skeleton={<Loading />}
    />
  );
}
