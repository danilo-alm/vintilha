import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { PlanningArea } from "@/modules/planning/components/planning-head";
import Agenda from "./agenda/loading";
import Budgets from "./budgets/loading";
import Goals from "./goals/loading";
import Overview from "./loading";
import Projection from "./projection/loading";

/** The strip stays while its pages change; each one also has what a finger shows of it coming in. */
export default function PlanningLayout({ children }: { children: ReactNode }) {
  return (
    <AreaPreviews
      value={{
        "/app/planning": <Overview />,
        "/app/planning/budgets": <Budgets />,
        "/app/planning/agenda": <Agenda />,
        "/app/planning/goals": <Goals />,
        "/app/planning/projection": <Projection />,
      }}
    >
      <PlanningArea>{children}</PlanningArea>
    </AreaPreviews>
  );
}
