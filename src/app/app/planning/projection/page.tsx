import { ProjectionPageClient } from "@/modules/planning/components/projection-page-client";
import Loading from "./loading";

export default async function ProjectionPage({
  searchParams,
}: {
  searchParams: Promise<{ until?: string; reserve?: string }>;
}) {
  return (
    <ProjectionPageClient input={await searchParams} skeleton={<Loading />} />
  );
}
