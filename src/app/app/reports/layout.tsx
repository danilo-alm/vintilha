import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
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

/** What each page of the area shows while a finger brings it in. */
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
      {children}
    </AreaPreviews>
  );
}
