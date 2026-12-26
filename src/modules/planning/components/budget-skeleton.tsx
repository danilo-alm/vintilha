import {
  SkeletonAnchor,
  SkeletonButton,
  SkeletonMonthSwitcher,
  SkeletonPanel,
  SkeletonRows,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "./planning-skeleton";

/** Limits and envelopes have the same frame. */
export function BudgetSkeleton() {
  const ways = <SkeletonSegmented widths={["w-12", "w-20"]} />;
  return (
    <PlanningSkeleton
      tools={
        <>
          <SkeletonMonthSwitcher />
          {ways}
          <SkeletonButton className="w-36" />
        </>
      }
      compact={
        <>
          <div className="flex items-center justify-between gap-3">
            <SkeletonMonthSwitcher />
            <SkeletonButton className="w-24" />
          </div>
          <div className="mt-2">{ways}</div>
        </>
      }
    >
      <SkeletonAnchor lines={2} />
      <SkeletonPanel className="mt-3 sm:mt-4">
        <SkeletonRows count={6} lead="sm" meter />
      </SkeletonPanel>
    </PlanningSkeleton>
  );
}
