import type { ReactNode } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { PlanningTools } from "./planning-head";

/** The frame of every planning page while it loads. The title and the strip are already there. */
export function PlanningSkeleton({
  tools,
  compact,
  children,
}: {
  tools?: ReactNode;
  compact?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageSkeleton>
      {tools && <PlanningTools tools={tools} compact={compact} />}
      {children}
    </PageSkeleton>
  );
}
