import {
  PageSkeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonHeader,
  SkeletonPanel,
  SkeletonPlanningTabs,
  SkeletonRows,
  SkeletonSegmented,
} from "@/components/ui/page-skeleton";

/** The timeline, which is what the page opens on; the calendar is a choice made from there. */
export default function Loading() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-36" />}
      />
      <SkeletonPlanningTabs />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SkeletonSegmented widths={["w-16", "w-16"]} />
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <SkeletonPanel
          flush
          actions={
            <div className="flex flex-wrap items-end gap-2">
              <SkeletonField label="w-8" className="w-36" />
              <SkeletonField label="w-8" className="w-36" />
              <SkeletonButton className="w-20" />
            </div>
          }
        >
          <SkeletonRows lead="md" count={7} />
        </SkeletonPanel>
        <div className="min-w-0 space-y-3">
          <SkeletonPanel flush icon>
            <SkeletonRows count={2} value={false} />
          </SkeletonPanel>
          <SkeletonPanel flush icon>
            <SkeletonRows count={3} />
          </SkeletonPanel>
        </div>
      </div>
    </PageSkeleton>
  );
}
