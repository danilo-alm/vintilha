import {
  PageSkeleton,
  SkeletonHeader,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonPlanningTabs,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-40" />
      <SkeletonPlanningTabs />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SkeletonMetric className="col-span-2 lg:col-span-1" />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <SkeletonPanel flush icon>
          <SkeletonRows dense count={5} />
        </SkeletonPanel>
        <SkeletonPanel flush icon>
          <SkeletonRows dense meta={false} count={5} />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}
