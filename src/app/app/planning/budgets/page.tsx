import { BudgetsPageClient } from "@/modules/planning/components/budgets-page-client";
import Loading from "./loading";

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  return (
    <BudgetsPageClient input={await searchParams} skeleton={<Loading />} />
  );
}
