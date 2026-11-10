import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ImportsPageSkeleton } from "@/modules/imports/components/imports-page-client";
import { ImportsPageQuery } from "@/modules/imports/components/imports-page-query";

export default async function ImportsPage({
  searchParams,
}: {
  searchParams: Promise<{ target?: string; id?: string; cycle?: string }>;
}) {
  const query = await searchParams;
  // Other areas link here with a target: the wizard is where that choice is made.
  if (query.target) {
    const next = new URLSearchParams();
    next.set("target", query.target);
    if (query.id) next.set("id", query.id);
    if (query.cycle) next.set("cycle", query.cycle);
    redirect(`/app/imports/new?${next}`);
  }
  return (
    <Suspense fallback={<ImportsPageSkeleton />}>
      <ImportsPageQuery />
    </Suspense>
  );
}
