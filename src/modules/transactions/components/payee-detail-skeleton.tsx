import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonAnchor,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton";
import { payeeLayout } from "../presentation/payee-layout";

export function PayeeDetailSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader back title="w-56" />
      <div className={payeeLayout}>
        <Card className="px-4 py-4.5 sm:px-6 sm:py-5.5">
          <SkeletonLine size="base" className="w-24" />
          <SkeletonLine className="mb-2 w-52" />
          {Array.from({ length: 7 }, (_, index) => (
            <div
              key={index}
              className="flex items-center gap-5 border-t border-divider py-4"
            >
              <SkeletonLine className="w-28" />
              <SkeletonLine className="flex-1" />
            </div>
          ))}
        </Card>
        <SkeletonAnchor lines={4} />
      </div>
    </PageSkeleton>
  );
}
