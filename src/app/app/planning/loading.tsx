import {
  SkeletonAnchor,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { PlanningSkeleton } from "@/modules/planning/components/planning-skeleton";

export default function Loading() {
  return (
    <PlanningSkeleton>
      <SkeletonAnchor lines={2} className="min-h-80 sm:min-h-96" />
      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((panel) => (
          <SkeletonPanel key={panel}>
            <SkeletonRows count={5} meta={false} />
          </SkeletonPanel>
        ))}
      </div>
    </PlanningSkeleton>
  );
}
