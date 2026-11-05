import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Landmark, Scale } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { todayInBrazil } from "@/lib/brazil-date";
import { ReconciliationCard } from "@/modules/reconciliation/components/reconciliation-card";
import { StartReconciliationForm } from "@/modules/reconciliation/components/start-form";

export default async function ReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; accountId?: string }>;
}) {
  const { accounts, balances, reconciliations, cookie } = await privatePage();
  const t = await getTranslations("Reconciliation");
  const query = await searchParams;
  const allAccounts = await accounts.list(cookie);
  const active = allAccounts.filter((account) => !account.archived);
  const filterAccount = allAccounts.find(
    (account) => account.id === query.accountId,
  );
  const status =
    query.status === "open" || query.status === "closed" ? query.status : "all";
  const all = await reconciliations.list(cookie, filterAccount?.id);
  const list = all.filter((item) => status === "all" || item.status === status);
  const summaries = await balances.summaries(cookie);
  const today = todayInBrazil();
  const start = (
    <FormDialog title={t("start")} triggerLabel={t("start")}>
      <StartReconciliationForm
        accounts={active}
        withoutReference={summaries
          .filter((summary) => !summary.reference)
          .map((summary) => summary.accountId)}
        initialAccountId={filterAccount?.id}
        defaultFrom={`${today.slice(0, 7)}-01`}
        defaultTo={today}
      />
    </FormDialog>
  );
  const href = (next: string, accountId = filterAccount?.id) => {
    const params = new URLSearchParams();
    if (next !== "all") params.set("status", next);
    if (accountId) params.set("accountId", accountId);
    const suffix = params.toString();
    return `/app/reconciliation${suffix ? `?${suffix}` : ""}`;
  };
  const count = (state: string) =>
    all.filter((item) => item.status === state).length;
  return (
    <>
      <PageHeader
        back={
          filterAccount
            ? {
                href: `/app/accounts/${filterAccount.id}`,
                label: filterAccount.nickname,
              }
            : undefined
        }
        title={t("title")}
        description={t("description")}
        actions={active.length > 0 && all.length > 0 ? start : undefined}
      />
      {all.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <SegmentedNav
            label={t("filterLabel")}
            scroll={false}
            items={[
              {
                href: href("all"),
                label: t("filterAll", { count: all.length }),
                current: status === "all",
              },
              {
                href: href("open"),
                label: t("filterOpen", { count: count("open") }),
                current: status === "open",
              },
              {
                href: href("closed"),
                label: t("filterClosed", { count: count("closed") }),
                current: status === "closed",
              },
            ]}
          />
          {filterAccount && (
            <Link
              href={href(status, "")}
              className="inline-flex min-h-11 items-center text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-7"
            >
              {t("showAllAccounts")}
            </Link>
          )}
        </div>
      )}
      {active.length === 0 && all.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title={t("noAccountsTitle")}
          description={t("noAccountsNote")}
          action={
            <Button asChild>
              <Link href="/app/accounts">{t("goToAccounts")}</Link>
            </Button>
          }
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Scale}
          title={t(all.length === 0 ? "emptyTitle" : "emptyFiltered")}
          description={all.length === 0 ? t("emptyNote") : undefined}
          action={all.length === 0 ? start : undefined}
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((item) => (
            <ReconciliationCard
              key={item.id}
              item={item}
              account={allAccounts.find((a) => a.id === item.accountId)}
            />
          ))}
        </ul>
      )}
    </>
  );
}
