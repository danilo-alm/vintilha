import { ChargeDetailClient } from "@/modules/cards/components/charge-detail-client";

export default async function ChargePage({
  params,
}: {
  params: Promise<{ id: string; chargeId: string }>;
}) {
  const { id, chargeId } = await params;
  return <ChargeDetailClient id={id} chargeId={chargeId} />;
}
