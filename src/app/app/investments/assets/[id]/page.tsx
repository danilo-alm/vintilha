import { privatePage } from "@/entrypoints/application";
import { AssetDetailClient } from "@/modules/investments/components/asset-detail-client";
import Loading from "./loading";

export default async function AssetPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { investmentMarket, cookie } = await privatePage();
  const { configured, source } = await investmentMarket.status(cookie);
  return (
    <AssetDetailClient
      id={id}
      market={{ configured, source }}
      skeleton={<Loading />}
    />
  );
}
