import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import Agenda from "./agenda/loading";
import Budgets from "./budgets/loading";
import Goals from "./goals/loading";
import Overview from "./loading";
import Projection from "./projection/loading";

/** What each page of the area shows while a finger brings it in. */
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
      {children}
    </AreaPreviews>
  );
}
