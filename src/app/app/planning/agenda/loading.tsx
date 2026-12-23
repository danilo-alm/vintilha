import { Card } from "@/components/ui/card";
import { PeriodBar } from "@/components/ui/period-bar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonSegmented,
  SkeletonPanel,
  SkeletonRows,
  SkeletonPlanningTabs,
} from "@/components/ui/page-skeleton";

/** The timeline, which is what the page opens on; the calendar is a choice made from there. */
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonPlanningTabs />
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-36" />}
      />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card className="min-w-0">
          <PeriodBar period={<Skeleton className="mx-2.5 h-3 w-32" />}>
            <SkeletonSegmented widths={["w-4", "w-4"]} />
          </PeriodBar>
          <SkeletonRows lead="md" count={7} />
        </Card>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush>
            <SkeletonRows count={2} value={false} />
          </SkeletonPanel>
          <SkeletonPanel flush>
            <SkeletonRows count={3} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}
