import { privatePage } from "@/entrypoints/application";
import { InvestmentsHomeClient } from "@/modules/investments/components/investments-home-client";
import Loading from "./loading";

export default async function InvestmentsPage() {
  const { investmentMarket, cookie } = await privatePage();
  const { configured } = await investmentMarket.status(cookie);
  return (
    <InvestmentsHomeClient
      marketConfigured={configured}
      skeleton={<Loading />}
    />
  );
}
