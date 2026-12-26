import { PlanningHomeClient } from "@/modules/planning/components/planning-home-client";
import Loading from "./loading";

export default function PlanningHome() {
  return <PlanningHomeClient skeleton={<Loading />} />;
}
