import { Suspense } from "react";
import { todayInBrazil } from "@/lib/brazil-date";
import { CardsPageClient } from "@/modules/cards/components/cards-page-client";
import { CardsPageSkeleton } from "@/modules/cards/components/cards-page-skeleton";

export default async function CardsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; archived?: string }>;
}) {
  const input = await searchParams;
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(input.month ?? "")
    ? input.month!
    : todayInBrazil().slice(0, 7);
  return (
    <Suspense fallback={<CardsPageSkeleton />}>
      <CardsPageClient month={month} archived={input.archived === "true"} />
    </Suspense>
  );
}
