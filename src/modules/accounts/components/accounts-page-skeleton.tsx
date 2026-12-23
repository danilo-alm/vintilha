"use client";

import {
  PageSkeleton,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAnchor,
  SkeletonCollectionGrid,
} from "@/components/ui/page-skeleton";

export function AccountsPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-32"
        actions={
          <>
            <SkeletonButton className="w-36 max-sm:hidden" />
            <SkeletonButton className="w-32" />
            <SkeletonButton className="w-11 pointer-fine:w-9" />
          </>
        }
      />
      <SkeletonAnchor lines={2} className="mb-3" />
      <SkeletonCollectionGrid
        count={6}
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
        footer
      />
    </PageSkeleton>
  );
}
