import { NetWorthPageClient } from "@/modules/investments/components/net-worth-page-client";
import Loading from "./loading";

export default function NetWorthPage() {
  return <NetWorthPageClient skeleton={<Loading />} />;
}
