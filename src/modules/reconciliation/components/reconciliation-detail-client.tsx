"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeftRight, Check, CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { usePrivatePageQuery } from "@/lib/private-page-query";
import type { AccountView } from "@/modules/accounts/domain/account";
import type { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { findInstitution } from "@/modules/institutions/catalog";
import { AdjustDialog } from "@/modules/reconciliation/components/adjust-dialog";
import {
  CloseReconciliation,
  DeleteReconciliation,
  ReopenReconciliation,
} from "@/modules/reconciliation/components/state-actions";
import {
  EntryList,
  formatDay,
} from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Label } from "@/modules/transactions/domain/ledger";
import { differenceResult } from "@/modules/balances/domain/balance";
import type { Ledger } from "@/modules/transactions/application/ledger";

/** One condition for closing: what it is, whether it holds, and how to resolve it when it does not. */
function Requirement({
  met,
  title,
  note,
  action,
}: {
  met: boolean;
  title: string;
  note?: string;
  action?: ReactNode;
}) {
  return (
    <li className="flex min-w-0 items-start gap-2">
      {met ? (
        <Check
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-success"
        />
      ) : (
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-warning"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] leading-5 font-medium">{title}</p>
        {note && (
          <p className="text-xs leading-4 text-muted-foreground">{note}</p>
        )}
        {action && <div className="mt-1">{action}</div>}
      </div>
    </li>
  );
}

type ReconciliationView = Awaited<ReturnType<Reconciliations["get"]>>;
type LedgerQuery = Awaited<ReturnType<Ledger["query"]>>;
type DetailResponse = {
  item: Pick<
    ReconciliationView,
    | "id"
    | "version"
    | "accountId"
    | "from"
    | "to"
    | "statementBalance"
    | "calculated"
    | "difference"
    | "status"
    | "note"
    | "limitation"
    | "referenceDate"
    | "pendingCount"
    | "canClose"
    | "adjustmentEntryId"
  > & {
    entryCount: number;
    movementCount: number;
  };
  account: Pick<AccountView, "id" | "nickname" | "currency" | "institutionId">;
  accounts: Pick<
    AccountView,
    "id" | "nickname" | "currency" | "institutionId" | "archived"
  >[];
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  result: Pick<
    LedgerQuery,
    "filters" | "entries" | "evidence" | "pending" | "unconverted"
  > & { entryCount: number };
  today: string;
};

export function ReconciliationDetailClient({
  id,
  skeleton,
}: {
  id: string;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Reconciliation");
  const b = useTranslations("Balances");
  const locale = useLocale();
  const query = usePrivatePageQuery<DetailResponse>(
    ["private", "balances", "reconciliation", id],
    `/api/reconciliations/${encodeURIComponent(id)}/page`,
  );
  if (query.isError)
    return (
      <>
        <PageHeader title={t("title")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const {
    item,
    account,
    accounts: allAccounts,
    labels,
    result,
    today,
  } = query.data;
  const institution = findInstitution(account.institutionId);
  const currency = account.currency;
  const open = item.status === "open";
  const filter = { accountId: item.accountId, from: item.from, to: item.to };
  const periodQuery = new URLSearchParams(filter).toString();
  const toLabel = formatDay(item.to, locale);
  const noReference = item.limitation === "noReference";
  const beforeReference = !noReference && item.calculated === null;
  const comparison = differenceResult(item.difference);
  const hasDifference = comparison === "above" || comparison === "below";
  const matches = comparison === "matches";
  const shownMovements = 50;

  return (
    <>
      <PageHeader
        back={{ href: "/app/reconciliation", label: t("back") }}
        title={account.nickname}
        meta={
          <>
            <InstitutionMark
              size="xs"
              accent={institution?.accent}
              secondaryAccent={institution?.secondaryAccent}
              logo={institution?.logo}
            />
            <span className="text-[13px] text-muted-foreground">
              {t("period", {
                from: formatDay(item.from, locale),
                to: toLabel,
              })}
            </span>
            <Badge tone={open ? "warning" : "success"}>
              {t(open ? "stateOpen" : "stateClosed")}
            </Badge>
          </>
        }
        actions={
          open ? (
            <DeleteReconciliation id={item.id} />
          ) : (
            <ReopenReconciliation id={item.id} version={item.version} />
          )
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <Card
            className="p-4"
            role="group"
            aria-labelledby="difference-heading"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <h2
                id="difference-heading"
                className="text-xs font-medium text-muted-foreground"
              >
                {t("differenceOn", { date: toLabel })}
              </h2>
              {matches && <Badge tone="success">{t("noDifference")}</Badge>}
            </div>
            <p
              className={`mt-1 font-semibold tracking-tight [overflow-wrap:anywhere] ${item.difference === null ? "text-2xl leading-8 font-medium" : "text-3xl leading-9"} ${hasDifference ? "text-warning" : ""}`}
            >
              <MoneyValue
                className={`whitespace-normal! ${matches ? "text-muted-foreground" : ""}`}
                value={item.difference}
                currency={currency}
              />
            </p>
            {hasDifference && (
              <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                {t(
                  comparison === "above" ? "differenceMore" : "differenceLess",
                )}
              </p>
            )}
            <StatGrid className="mt-4 grid-cols-2 border-t border-divider pt-3">
              <Stat label={t("bankBalance")}>
                <MoneyValue
                  className="whitespace-normal!"
                  value={item.statementBalance}
                  currency={currency}
                />
              </Stat>
              <Stat label={t("calculatedBalance")}>
                <MoneyValue
                  className="whitespace-normal!"
                  value={item.calculated}
                  currency={currency}
                />
              </Stat>
            </StatGrid>
            {item.note && (
              <p className="mt-3 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                {item.note}
              </p>
            )}
          </Card>

          {noReference && (
            <Notice tone="warning" role="note" title={t("noReferenceTitle")}>
              {t("noReferenceNote")}
            </Notice>
          )}

          {open ? (
            <Card
              className="p-4"
              role="group"
              aria-labelledby="close-requirements"
            >
              <h2
                id="close-requirements"
                className="text-sm leading-5 font-semibold"
              >
                {t("requirementsTitle")}
              </h2>
              <ul className="mt-3 space-y-3">
                <Requirement
                  met={!noReference && !beforeReference}
                  title={t(
                    noReference
                      ? "requirementNoReference"
                      : beforeReference
                        ? "requirementBeforeReference"
                        : "requirementReference",
                  )}
                  note={
                    beforeReference && item.referenceDate
                      ? t("requirementBeforeReferenceNote", {
                          date: formatDay(item.referenceDate, locale),
                        })
                      : undefined
                  }
                  action={
                    noReference ? (
                      <FormDialog
                        title={b("formNew")}
                        triggerLabel={b("setReference")}
                        triggerVariant="soft"
                        triggerSize="sm"
                      >
                        <BalanceReferenceForm
                          accountId={account.id}
                          reference={null}
                          today={today}
                          currency={currency}
                        />
                      </FormDialog>
                    ) : beforeReference ? (
                      <Button asChild variant="soft" size="sm">
                        <Link href={`/app/accounts/${account.id}`}>
                          {t("reviewReference")}
                        </Link>
                      </Button>
                    ) : undefined
                  }
                />
                <Requirement
                  met={matches}
                  title={t(
                    matches
                      ? "requirementZero"
                      : hasDifference
                        ? "requirementDifference"
                        : "requirementNotCalculated",
                  )}
                  note={
                    hasDifference ? t("requirementDifferenceNote") : undefined
                  }
                  action={
                    hasDifference ? (
                      <FormDialog
                        title={t("addMovement")}
                        description={t("movementAccount", {
                          account: account.nickname,
                        })}
                        triggerLabel={t("addMovement")}
                        triggerVariant="soft"
                        triggerSize="sm"
                        size="lg"
                      >
                        <EntryForm
                          accounts={allAccounts}
                          labels={labels}
                          fixedAccountId={account.id}
                          returnQuery={periodQuery}
                        />
                      </FormDialog>
                    ) : undefined
                  }
                />
                <Requirement
                  met={item.pendingCount === 0}
                  title={
                    item.pendingCount === 0
                      ? t("requirementNoPending")
                      : t("requirementPending", { count: item.pendingCount })
                  }
                  action={
                    item.pendingCount > 0 ? (
                      <Button asChild variant="soft" size="sm">
                        <Link
                          href={`/app/transactions?${periodQuery}&status=pending`}
                        >
                          {t("reviewPending")}
                        </Link>
                      </Button>
                    ) : undefined
                  }
                />
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-divider pt-3">
                {hasDifference && (
                  <AdjustDialog
                    id={item.id}
                    version={item.version}
                    currency={currency}
                    dateLabel={toLabel}
                  />
                )}
                <CloseReconciliation
                  id={item.id}
                  version={item.version}
                  disabled={!item.canClose}
                  count={item.movementCount}
                />
              </div>
              {item.canClose && (
                <p className="mt-2 text-xs leading-4 text-muted-foreground">
                  {t("closeHint")}
                </p>
              )}
            </Card>
          ) : (
            <Notice role="note" title={t("protectedTitle")}>
              {t("protectedNote", { count: item.entryCount })}
            </Notice>
          )}

          {item.adjustmentEntryId && (
            <p className="text-xs leading-4 text-muted-foreground">
              {t("adjustmentRecorded")}{" "}
              <Link
                href={`/app/transactions/${item.adjustmentEntryId}`}
                className="font-medium text-primary hover:underline"
              >
                {t("adjustmentOpen")}
              </Link>
            </p>
          )}
        </div>

        <Section
          className="mt-2 xl:mt-0"
          title={t("movementsTitle")}
          description={t("movementsCount", { count: result.entryCount })}
          actions={
            result.entryCount > shownMovements ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/app/transactions?${periodQuery}`}>
                  {t("viewAllMovements")}
                </Link>
              </Button>
            ) : undefined
          }
        >
          {result.entries.length > 0 ? (
            <EntryList
              result={{
                ...result,
                entries: result.entries.slice(0, shownMovements),
              }}
              accounts={allAccounts}
              labels={labels}
              contextAccountId={account.id}
              returnQuery={periodQuery}
            />
          ) : (
            <EmptyState
              icon={ArrowLeftRight}
              heading="p"
              title={t("movementsEmpty")}
              description={t("movementsEmptyNote")}
            />
          )}
        </Section>
      </div>
    </>
  );
}
