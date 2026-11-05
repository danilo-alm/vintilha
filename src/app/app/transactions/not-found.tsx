import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
export default async function EntryNotFound() {
  const t = await getTranslations("LedgerFlow");
  return (
    <>
      <h1 className="sr-only">{t("entryNotFound")}</h1>
      <EmptyState
        icon={SearchX}
        tone="neutral"
        heading="p"
        title={t("entryNotFound")}
        description={t("notFound")}
        action={
          <Button asChild variant="outline">
            <Link href="/app/transactions">{t("back")}</Link>
          </Button>
        }
      />
    </>
  );
}
