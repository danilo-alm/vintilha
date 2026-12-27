import {
  SkeletonButton,
  SkeletonLine,
  SkeletonPanel,
  SkeletonRows,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "@/modules/planning/components/planning-skeleton";

export default function Loading() {
  const view = <SkeletonSegmented widths={["w-10", "w-20"]} />;
  return (
    <PlanningSkeleton
      tools={
        <>
          {view}
          <SkeletonButton className="w-40" />
        </>
      }
      compact={
        <div className="flex items-center justify-between gap-3">
          {view}
          <SkeletonButton className="w-24" />
        </div>
      }
    >
      <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <SkeletonPanel title="w-40">
          <SkeletonRows count={8} lead="sm" />
        </SkeletonPanel>
        <SkeletonPanel title="w-24" className="max-sm:hidden">
          <SkeletonRows count={6} lead="sm" />
        </SkeletonPanel>
        <SkeletonPanel title="w-24" className="sm:hidden">
          <SkeletonLine size="xs" className="w-48" />
        </SkeletonPanel>
      </div>
    </PlanningSkeleton>
  );
}
