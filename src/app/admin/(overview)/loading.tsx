import {
  PageSkeleton,
  SkeletonChart,
  SkeletonHeader,
  SkeletonLink,
  SkeletonMetric,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-56" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <SkeletonMetric key={item} detail />
        ))}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <SkeletonPanel icon className="lg:col-span-2">
          <SkeletonChart className="h-56" />
        </SkeletonPanel>
        <SkeletonPanel icon flush actions={<SkeletonLink />}>
          <SkeletonRows dense count={7} />
        </SkeletonPanel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <SkeletonPanel
          icon
          flush
          className="lg:col-span-2"
          actions={<SkeletonLink />}
        >
          <SkeletonRows dense count={6} />
        </SkeletonPanel>
        <SkeletonPanel icon flush actions={<SkeletonLink />}>
          <SkeletonRows dense count={5} />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}
