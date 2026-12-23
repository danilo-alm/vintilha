import {
  PageSkeleton,
  SkeletonButton,
  SkeletonLine,
  SkeletonLink,
  SkeletonMeter,
  SkeletonSegmented,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonPanel,
  SkeletonRows,
  SkeletonChart,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** The overview only: the route group keeps this skeleton from wrapping the other /app routes. */
export default function Loading() {
  const link = <SkeletonLink />;
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <SkeletonAnchor
        figures={2}
        lines={[4, 2]}
        period={<Skeleton className="mx-2 h-3 w-16" />}
      />
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <SkeletonPanel title="w-44">
          {/* The compared period goes under the title on a phone. */}
          <SkeletonLine size="xs" className="mb-7 w-28 sm:hidden" />
          {[0, 1].map((item) => (
            <div key={item} className="mt-2 first:mt-0">
              <div className="flex items-center justify-between gap-3">
                <SkeletonLine className="w-20" />
                <SkeletonLine size="xl" className="w-40" />
              </div>
              <Skeleton className="mt-1 h-4 w-full rounded-sm" />
            </div>
          ))}
          <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-divider pt-2.5">
            <SkeletonLine className="w-20" />
            <SkeletonLine size="2xl" className="w-44" />
          </div>
          <div className="mt-1 flex min-h-11 items-center justify-between gap-3 pointer-fine:min-h-8">
            <SkeletonLine className="w-28" />
            <SkeletonLine className="w-20" />
          </div>
        </SkeletonPanel>
        <SkeletonPanel flush actions={link}>
          <SkeletonRows dense lead="md" count={4} />
        </SkeletonPanel>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <SkeletonPanel flush actions={link}>
          <SkeletonRows meta={false} lead="md" count={2} />
        </SkeletonPanel>
        <SkeletonPanel flush actions={link}>
          <div className="px-4 pb-3">
            {[0, 1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="flex min-h-6.5 items-center justify-between gap-3"
              >
                <SkeletonLine className="w-36" />
                <SkeletonLine className="w-4" />
              </div>
            ))}
          </div>
        </SkeletonPanel>
        <SkeletonPanel actions={link}>
          <SkeletonLine size="xl" className="w-3/5" />
          <SkeletonMeter className="mt-1.5 h-2.5" />
          <SkeletonLine size="xs" className="mt-1.5 w-4/5" />
        </SkeletonPanel>
        <SkeletonPanel actions={link}>
          <div className="space-y-2.5">
            {[0, 1, 2].map((item) => (
              <div key={item}>
                <SkeletonLine size="xs" className="w-2/5" />
                <SkeletonMeter className="mt-1" />
              </div>
            ))}
          </div>
        </SkeletonPanel>
      </div>
      {/* Below `lg` one of the charts at a time, chosen above them. */}
      <SkeletonSegmented
        className="mt-3 lg:hidden"
        widths={["w-12", "w-16", "w-16", "w-14"]}
      />
      <div className="mt-2 grid gap-3 lg:mt-3 lg:grid-cols-2">
        <SkeletonPanel title="w-48">
          <SkeletonChart className="h-44" />
          <SkeletonLink className="mt-2 w-36 pointer-fine:min-h-8" />
        </SkeletonPanel>
        <SkeletonPanel className="max-lg:hidden" actions={link}>
          <SkeletonChart variant="area" className="h-44" />
          <SkeletonLink className="mt-2 w-36 pointer-fine:min-h-8" />
        </SkeletonPanel>
      </div>
    </PageSkeleton>
  );
}
