import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonPanel,
  SkeletonSection,
  SkeletonRows,
  SkeletonPlanningTabs,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonPlanningTabs />
      <SkeletonHeader title="w-40" />
      <SkeletonAnchor lines={4} />
      <SkeletonPanel className="mt-3" flush>
        <SkeletonRows count={2} />
      </SkeletonPanel>
      <SkeletonSection actions={<SkeletonButton className="w-32" />}>
        <SkeletonPanel flush>
          <SkeletonRows count={2} />
        </SkeletonPanel>
      </SkeletonSection>
    </PageSkeleton>
  );
}
