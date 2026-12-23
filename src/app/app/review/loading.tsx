import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonFilters,
  SkeletonTile,
  SkeletonSection,
} from "@/components/ui/page-skeleton";
import { Card } from "@/components/ui/card";

export default function Loading() {
  // One whole-width card per section, as when each group has one item to decide.
  const card = (
    <Card className="flex min-w-0 flex-col gap-3 p-3.5">
      <div className="flex items-center gap-2.5">
        <SkeletonTile size="md" />
        <SkeletonLine className="w-36" />
      </div>
      <div className="rows rounded-lg bg-background">
        {[0, 1].map((line) => (
          <div
            key={line}
            className="flex min-h-13 items-center justify-between gap-3 px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <SkeletonLine className="w-28" />
              <SkeletonLine size="xs" className="w-48 max-w-full" />
            </div>
            <SkeletonLine className="w-16 shrink-0" />
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <SkeletonButton size="sm" className="w-28" />
        <SkeletonButton size="sm" className="w-32" />
      </div>
    </Card>
  );
  return (
    <PageSkeleton>
      <SkeletonHeader title="w-44" />
      <SkeletonFilters
        className="mb-1"
        widths={["w-20", "w-28", "w-28", "w-24"]}
      />
      {[0, 1].map((item) => (
        <SkeletonSection key={item} className="mt-5">
          {card}
        </SkeletonSection>
      ))}
    </PageSkeleton>
  );
}
