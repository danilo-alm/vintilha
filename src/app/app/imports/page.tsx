import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FileUp, Upload } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { findInstitution } from "@/modules/institutions/catalog";
import { BatchCard } from "@/modules/imports/components/batch-card";
import { FullExport } from "@/modules/imports/components/full-export";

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
  const { imports, accounts, cards, cookie } = await privatePage();
  const [batches, accountList, cardList] = await Promise.all([
    imports.list(cookie),
    accounts.list(cookie),
    cards.list(cookie),
  ]);
  const t = await getTranslations("Imports");
  const destinationOf = (target: { type: string; id: string | null }) => {
    const found =
      target.type === "card"
        ? cardList.find((item) => item.id === target.id)
        : accountList.find((item) => item.id === target.id);
    const institution = findInstitution(found?.institutionId ?? null);
    return {
      label: found?.nickname ?? t("unknownDestination"),
      logo: institution?.logo,
      accent: institution?.accent,
      secondaryAccent: institution?.secondaryAccent,
    };
  };
  const start = (
    <Button asChild>
      <Link href="/app/imports/new">
        <Upload aria-hidden="true" />
        {t("newImport")}
      </Link>
    </Button>
  );
  return (
    <>
      <PageHeader
        title={t("pageTitle")}
        description={t("pageDescription")}
        actions={batches.length > 0 ? start : undefined}
      />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section aria-label={t("listTitle")} className="min-w-0">
          {batches.length === 0 ? (
            <EmptyState
              icon={FileUp}
              title={t("emptyTitle")}
              description={t("emptyNote")}
              action={start}
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {batches.map((batch) => (
                <BatchCard
                  key={batch.id}
                  id={batch.id}
                  fileName={batch.fileName}
                  format={batch.format}
                  recordedAt={batch.recordedAt}
                  counts={batch.counts}
                  destination={destinationOf(batch.target)}
                />
              ))}
            </ul>
          )}
        </section>
        <FullExport />
      </div>
    </>
  );
}
