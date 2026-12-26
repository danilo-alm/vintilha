import {
  SkeletonAnchor,
  SkeletonButton,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "@/modules/planning/components/planning-skeleton";

export default function Loading() {
  const create = <SkeletonButton className="w-32" />;
  return (
    <PlanningSkeleton
      tools={create}
      compact={<div className="flex justify-end">{create}</div>}
    >
      <SkeletonAnchor figures={2} lines={0} />
      <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <SkeletonPanel title="w-56">
          <SkeletonRows count={4} lead="sm" meter />
        </SkeletonPanel>
        <SkeletonPanel title="w-40">
          <SkeletonRows count={3} lead="sm" meter value={false} />
        </SkeletonPanel>
      </div>
    </PlanningSkeleton>
  );
}
