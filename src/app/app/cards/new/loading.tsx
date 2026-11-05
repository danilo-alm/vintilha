import { SkeletonFormPage } from "@/components/ui/page-skeleton";

export default function Loading() {
  return (
    <SkeletonFormPage fields={6} formClassName="grid gap-3 sm:grid-cols-2" />
  );
}
