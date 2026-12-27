import {
  SkeletonAnchor,
  SkeletonButton,
  SkeletonPanel,
  SkeletonRows,
  SkeletonSum,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "@/modules/planning/components/planning-skeleton";

export default function Loading() {
  return (
    <PlanningSkeleton>
      <SkeletonAnchor lines={0} className="min-h-72 sm:min-h-88" />
      <SkeletonPanel title="w-52" className="mt-3 sm:mt-4">
        <div className="grid items-start gap-x-14 gap-y-4 lg:grid-cols-2">
          <div className="flex gap-2">
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-36" />
          </div>
          <div>
            <SkeletonSum lines={4} />
          </div>
        </div>
      </SkeletonPanel>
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
