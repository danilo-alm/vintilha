import { CardDetailClient } from "@/modules/cards/components/card-detail-client";

export default async function CardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CardDetailClient id={id} />;
}
