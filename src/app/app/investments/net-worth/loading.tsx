import {
  PageSkeleton,
  SkeletonButton,
  SkeletonChart,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back actions={<SkeletonButton className="w-28" />} />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <SkeletonMetric className="col-span-2 xl:col-span-4" />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonLine size="xs" className="mt-2 w-2/3 max-w-xl" />
      <SkeletonPanel className="mt-3" title="w-40">
        <SkeletonChart variant="area" />
      </SkeletonPanel>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        {[0, 1].map((item) => (
          <SkeletonPanel key={item} flush icon>
            <SkeletonRows count={3} />
          </SkeletonPanel>
        ))}
      </div>
    </PageSkeleton>
  );
}
