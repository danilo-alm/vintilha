import { RatesPageClient } from "@/modules/currencies/components/rates-page-client";
import Loading from "./loading";

export default async function RatesPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string }>;
}) {
  return (
    <RatesPageClient
      requested={(await searchParams).currency}
      skeleton={<Loading />}
    />
  );
}
