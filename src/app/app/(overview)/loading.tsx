import {
  PageSkeleton,
  SkeletonButton,
  SkeletonChart,
  SkeletonHeader,
  SkeletonLine,
  SkeletonLink,
  SkeletonMeter,
  SkeletonMonthSwitcher,
  SkeletonRows,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

const card =
  "min-w-0 rounded-xl border border-outline bg-card px-4 py-4.5 sm:px-6 sm:py-5.5";
/** Two parts of one card on a computer; on a phone each is its own card. */
const pair =
  "flex min-w-0 flex-col gap-3 max-sm:contents sm:gap-7 sm:rounded-xl sm:border sm:border-outline sm:bg-card sm:px-6 sm:py-5.5";
const part =
  "min-w-0 max-sm:rounded-xl max-sm:border max-sm:border-outline max-sm:bg-card max-sm:px-4 max-sm:py-4.5";

function Title({ width, link = true }: { width: string; link?: boolean }) {
  return (
    <div className="flex min-h-7 items-center justify-between gap-3">
      <SkeletonLine className={width} />
      {link && <SkeletonLink className="pointer-fine:min-h-7" />}
    </div>
  );
}

/** The overview only: the route group keeps this skeleton from wrapping the other /app routes. */
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-24"
        actions={
          <>
            <SkeletonMonthSwitcher />
            <SkeletonButton className="w-36 rounded-full max-sm:hidden" />
          </>
        }
      />
      <div className="grid gap-3 sm:gap-4">
        <div className="night min-w-0 rounded-xl border border-outline bg-card px-4 py-4.5 sm:px-6 sm:pt-6 sm:pb-5.5">
          <div className="grid gap-x-7 gap-y-3.5 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-center">
            <div>
              <SkeletonLine className="w-48" />
              <div className="flex h-12 items-center">
                <Skeleton className="h-9 w-56 max-w-full" />
              </div>
              <SkeletonLine className="w-40" />
            </div>
            <SkeletonChart variant="area" className="h-44 sm:h-[13.4rem]" />
          </div>
          <div className="mt-3 sm:mt-4.5 lg:flex lg:justify-between lg:border-t lg:border-divider lg:pt-4">
            {["w-36", "w-28", "w-32", "w-28", "w-24"].map((width, index) => (
              <div
                key={index}
                className="flex min-h-11 items-center justify-between gap-3 lg:flex-col lg:items-start lg:gap-1"
              >
                <SkeletonLine className={width} />
                <SkeletonLine className="w-24" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
          <div className={pair}>
            <div className={part}>
              <Title width="w-32" />
              <div className="-mx-4 mt-2">
                <SkeletonRows lead="sm" count={5} />
              </div>
            </div>
            <div
              className={`${part} max-sm:order-2 sm:border-t sm:border-divider sm:pt-7`}
            >
              <Title width="w-36" />
              <SkeletonLine size="2xl" className="mt-2 w-3/5" />
              <SkeletonMeter className="mt-3 h-3.5" />
              <SkeletonLine className="mt-3 w-4/5" />
            </div>
          </div>
          <div className={pair}>
            <div className={part}>
              <Title width="w-36" link={false} />
              {[0, 1].map((item) => (
                <div key={item} className="mt-4">
                  <div className="flex items-center justify-between gap-3">
                    <SkeletonLine className="w-16" />
                    <SkeletonLine size="xl" className="w-32" />
                  </div>
                  <SkeletonMeter className="mt-1.5 h-3" />
                  <SkeletonLine size="xs" className="mt-1.5 w-48" />
                </div>
              ))}
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-divider pt-2.5">
                <SkeletonLine className="w-36" />
                <SkeletonLine size="xl" className="w-32" />
              </div>
            </div>
            <div
              className={`${part} max-sm:order-1 sm:border-t sm:border-divider sm:pt-7`}
            >
              <Title width="w-28" />
              {[0, 1, 2, 3, 4].map((item) => (
                <div key={item} className="mt-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <SkeletonLine className="w-28" />
                    <SkeletonLine className="w-20" />
                  </div>
                  <SkeletonMeter className="mt-1.5" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
          <div className={card}>
            <Title width="w-16" />
            {[0, 1, 2].map((item) => (
              <div key={item} className="mt-4">
                <SkeletonLine className="w-3/5" />
                <SkeletonMeter className="mt-1.5" />
                <SkeletonLine size="xs" className="mt-1.5 w-2/5" />
              </div>
            ))}
          </div>
          <div className={card}>
            <Title width="w-24" />
            <SkeletonLine size="2xl" className="mt-2 w-3/5" />
            <SkeletonChart variant="area" className="mt-2 h-44" />
          </div>
          <div className={card}>
            <Title width="w-44" link={false} />
            <SkeletonChart className="mt-8 h-48" />
          </div>
        </div>
      </div>
    </PageSkeleton>
  );
}
