import { AssetDetailClient } from "@/modules/investments/components/asset-detail-client";
import Loading from "./loading";

export default async function AssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AssetDetailClient id={id} skeleton={<Loading />} />;
}
