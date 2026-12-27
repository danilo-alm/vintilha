import { Card } from "@/components/ui/card";
import {
  PageSkeleton,
  SkeletonAnchor,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton";

/** The list of banks, or one bank, before the first answer. */
export function ConnectionsSkeleton({ detail = false }: { detail?: boolean }) {
  return (
    <PageSkeleton>
      <SkeletonHeader
        back={detail}
        actions={
          <>
            {!detail && <SkeletonButton className="w-40" />}
            <SkeletonButton className="w-40" />
          </>
        }
      />
      <div className="grid gap-3">
        <SkeletonAnchor lines={detail ? 0 : 3} />
        {detail ? (
          <Card className="p-4 sm:p-6">
            {[0, 1].map((item) => (
              <div key={item} className="flex min-h-14 items-center gap-3">
                <SkeletonLine className="w-1/2" />
              </div>
            ))}
          </Card>
        ) : (
          <SkeletonCollectionGrid
            count={4}
            primary={<SkeletonLine className="w-2/3" />}
          />
        )}
      </div>
    </PageSkeleton>
  );
}
