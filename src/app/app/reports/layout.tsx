import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { ReportTabs } from "@/modules/reports/components/report-tabs";
import {
  PageSkeleton,
  SkeletonCollectionGrid,
  SkeletonHeader,
} from "@/components/ui/page-skeleton";
import Report from "./loading";

const list = (
  <PageSkeleton>
    <SkeletonHeader title="w-40" />
    <SkeletonCollectionGrid count={4} />
  </PageSkeleton>
);

/** The strip stays while its pages change; each one also has what a finger shows of it coming in. */
export default function ReportsLayout({ children }: { children: ReactNode }) {
  return (
    <AreaPreviews
      value={{
        "/app/reports": <Report />,
        "/app/reports?tab=versions": list,
        "/app/reports?tab=closing": list,
        "/app/reports?tab=schedules": list,
      }}
    >
      <ReportTabs />
      {children}
    </AreaPreviews>
  );
}
