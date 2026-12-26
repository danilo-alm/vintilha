"use client";

import {
  PageSkeleton,
  SkeletonAnchor,
  SkeletonButton,
  SkeletonHeader,
  SkeletonPanel,
  SkeletonRows,
} from "@/components/ui/page-skeleton";

export function AccountsPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-32"
        actions={
          <>
            <SkeletonButton className="w-24 max-sm:hidden" />
            <SkeletonButton className="w-11 pointer-fine:w-9" />
            <SkeletonButton className="w-32" />
          </>
        }
      />
      <div className="grid gap-3 sm:gap-4">
        <SkeletonAnchor lines={3} />
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {[3, 2, 1].map((count) => (
            <SkeletonPanel key={count}>
              <SkeletonRows count={count} />
            </SkeletonPanel>
          ))}
        </div>
      </div>
    </PageSkeleton>
  );
}
