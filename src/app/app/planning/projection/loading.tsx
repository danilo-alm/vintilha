import {
  SkeletonAnchor,
  SkeletonButton,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "@/modules/planning/components/planning-skeleton";

export default function Loading() {
  return (
    <PlanningSkeleton>
      <SkeletonAnchor lines={2} className="lg:min-h-80" />
      <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
        <SkeletonPanel title="w-36">
          <SkeletonRows count={4} lead="sm" />
        </SkeletonPanel>
        <SkeletonPanel title="w-16">
          <SkeletonButton className="w-36" />
        </SkeletonPanel>
      </div>
    </PlanningSkeleton>
  );
}
