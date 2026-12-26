import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader back title="w-56" />
      <div className="flex flex-col-reverse gap-3 sm:gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_18.75rem] lg:items-start">
        <SkeletonEntryList count={8} />
        <Card className="space-y-4 px-4 py-4.5 sm:px-6 sm:py-5">
          <SkeletonLine className="w-40" />
          <SkeletonLine size="2xl" className="w-48" />
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index}>
              <SkeletonLine className="w-full" />
              <Skeleton className="mt-2 h-1.5 w-full" />
            </div>
          ))}
        </Card>
      </div>
    </PageSkeleton>
  );
}
