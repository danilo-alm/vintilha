import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonIdentityMeta,
  SkeletonLine,
  SkeletonPanel,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export function AccountDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={<SkeletonIdentityMeta />}
        actions={
          <>
            <SkeletonButton className="w-24 max-sm:hidden" />
            <SkeletonButton className="w-40 max-sm:hidden" />
          </>
        }
      />
      <div className="grid gap-3 sm:gap-4">
        <Card className="night grid gap-x-8 gap-y-3 px-4 py-4.5 sm:px-6 sm:py-5.5 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-center">
          <div>
            <SkeletonLine className="w-20" />
            <Skeleton className="mt-2 h-10 w-44" />
            <SkeletonLine className="mt-3 w-52" />
          </div>
          <Skeleton className="h-44 w-full lg:h-56" />
        </Card>
        <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <SkeletonPanel className="xl:col-start-2 xl:row-start-1">
            <div className="grid gap-4">
              {["w-full", "w-full", "w-2/3"].map((width, index) => (
                <SkeletonLine key={index} className={width} />
              ))}
              <Skeleton className="h-11 w-full rounded-control" />
            </div>
          </SkeletonPanel>
          <SkeletonPanel
            className="xl:col-start-1 xl:row-start-1"
            title="w-28"
            actions={
              <SkeletonSegmented
                widths={["w-8", "w-14", "w-14", "w-20", "w-16"]}
              />
            }
          >
            <SkeletonEntryList bare />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}
