import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonAnchor,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { payeeLayout } from "../presentation/payee-layout";

export function PayeeDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader back title="w-56" />
      <div className={payeeLayout}>
        <div className="min-w-0 space-y-3">
          <SkeletonAnchor lines={0} />
          <Card className="space-y-3 px-4 pt-3.5 pb-4">
            <SkeletonLine size="base" className="w-20" />
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index}>
                <div className="flex justify-between gap-3">
                  <SkeletonLine className="w-14" />
                  <SkeletonLine className="w-20" />
                </div>
                <Skeleton className="mt-1 h-1.5 w-full rounded-sm" />
              </div>
            ))}
          </Card>
        </div>
        <div className="min-w-0">
          <SkeletonLine size="base" className="mb-2.5 w-28" />
          <SkeletonEntryList count={6} />
        </div>
      </div>
    </PageSkeleton>
  );
}
