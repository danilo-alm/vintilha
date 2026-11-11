import { GoalsPageClient } from "@/modules/planning/components/goals-page-client";
import Loading from "./loading";

export default function GoalsPage() {
  return <GoalsPageClient skeleton={<Loading />} />;
}
