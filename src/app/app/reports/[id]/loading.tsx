import { Columns } from "@/components/ui/columns";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonBadge,
  SkeletonHeader,
  SkeletonStats,
  SkeletonPanel,
  SkeletonTable,
} from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back
        meta={
          <>
            <SkeletonBadge className="w-20" />
            <SkeletonBadge />
          </>
        }
        actions={
          <>
            <SkeletonButton className="w-20" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="space-y-3">
        <SkeletonPanel>
          <SkeletonStats count={4} className="sm:grid-cols-2 xl:grid-cols-4" />
        </SkeletonPanel>
        <Columns>
          <SkeletonPanel flush>
            <SkeletonTable columns={3} />
          </SkeletonPanel>
          <SkeletonPanel flush>
            <SkeletonTable columns={2} />
          </SkeletonPanel>
        </Columns>
      </div>
    </PageSkeleton>
  );
}
