import { InvestmentsHomeClient } from "@/modules/investments/components/investments-home-client";
import Loading from "./loading";

export default function InvestmentsPage() {
  return <InvestmentsHomeClient skeleton={<Loading />} />;
}
