"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AccountsIcon, BalanceIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { MotionList } from "@/components/ui/motion-list";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { useReconciliations } from "@/lib/entity-selectors";
import { ReconciliationCard } from "./reconciliation-card";
import { StartReconciliationForm } from "./start-form";

/** Reconciliations by status and account, computed from the synced entities. */
export function ReconciliationsPageClient({
  input,
  skeleton,
}: {
  input: { status?: string; accountId?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Reconciliation");
  const query = useReconciliations();
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} description={t("description")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const {
    accounts: allAccounts,
    reconciliations,
    summaries,
    today,
  } = query.data;
  const active = allAccounts.filter((account) => !account.archived);
  const filterAccount = allAccounts.find(
    (account) => account.id === input.accountId,
  );
  const status =
    input.status === "open" || input.status === "closed" ? input.status : "all";
  const all = reconciliations.filter(
    (item) => !filterAccount || item.accountId === filterAccount.id,
  );
  const list = all.filter((item) => status === "all" || item.status === status);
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
          icon={AccountsIcon}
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
          icon={BalanceIcon}
          title={t(all.length === 0 ? "emptyTitle" : "emptyFiltered")}
          description={all.length === 0 ? t("emptyNote") : undefined}
          action={all.length === 0 ? start : undefined}
        />
      ) : (
        <div>
          <MotionList of={status} className="grid gap-3 md:grid-cols-2">
            {list.map((item) => (
              <ReconciliationCard
                key={item.id}
                item={item}
                account={allAccounts.find((a) => a.id === item.accountId)}
              />
            ))}
          </MotionList>
          <SwitchMotion value={status} order={["all", "open", "closed"]} />
        </div>
      )}
    </>
  );
}
