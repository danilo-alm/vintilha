import { SharingDetailClient } from "@/modules/sharing/components/sharing-detail-client";
import Loading from "./loading";

export default async function SplitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SharingDetailClient id={id} skeleton={<Loading />} />;
}
