import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonPanel,
  SkeletonRows,
  SkeletonChart,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back actions={<SkeletonButton className="w-28" />} />
      <SkeletonAnchor lines={4} />
      <SkeletonPanel className="mt-3" title="w-40">
        <SkeletonChart variant="area" />
      </SkeletonPanel>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        {[0, 1].map((item) => (
          <SkeletonPanel key={item} flush>
            <SkeletonRows count={3} />
          </SkeletonPanel>
        ))}
      </div>
    </PageSkeleton>
  );
}
