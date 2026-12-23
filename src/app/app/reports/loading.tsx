import { Columns } from "@/components/ui/columns";
import {
  PageSkeleton,
  SkeletonLine,
  SkeletonButton,
  SkeletonHeader,
  SkeletonAreaNav,
  SkeletonPanel,
  SkeletonTable,
  SkeletonLink,
} from "@/components/ui/page-skeleton";

/** The default tab, which builds a report from the filters folded in its header. */
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonAreaNav widths={["w-14", "w-24", "w-24", "w-24"]} />
      <SkeletonHeader title="w-40" />
      <div className="space-y-3">
        <SkeletonPanel actions={<SkeletonButton className="w-28" />}>
          <SkeletonLine className="w-56" />
          <SkeletonLink className="mt-1 w-52 pointer-fine:min-h-8" />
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
