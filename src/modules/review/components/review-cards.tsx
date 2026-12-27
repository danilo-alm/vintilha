"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, Copy, FileWarning, Repeat } from "lucide-react";
import { TransactionsIcon } from "@/components/icons";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Card, inset } from "@/components/ui/card";
import { useRecordDay } from "@/lib/use-day-month";
import { CollectionCard } from "@/components/ui/collection-card";
import { HelpPopover } from "@/components/ui/help-popover";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { RecurrenceSuggestionActions } from "@/modules/planning/components/recurrence-suggestion";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { ReviewItem } from "../application/review";
import { DuplicateActions, TransferActions } from "./review-actions";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

type Accounts = Map<string, AccountView>;
type ReviewEntry = ReviewItem["entries"][number];

/** Item resolved elsewhere: the card is the link, so the only decision is opening it. */
export function UncategorizedCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const t = useTranslations("Review");
  const recordDay = useRecordDay();
  const entry = item.entries[0];
  if (!entry) return null;
  const account = accounts.get(entry.accountId);
  const institution = findInstitution(account?.institutionId ?? null);
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`review-${entry.id}`}
        href={`/app/transactions/${entry.id}`}
        title={entry.description || entry.payee || t("noDescription")}
        subtitle={[recordDay(entry.date), account?.nickname]
          .filter(Boolean)
          .join(" · ")}
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={accountIcon(account)}
        primary={
          <p className="text-base leading-6 font-semibold tracking-tight">
            <span aria-hidden="true">
              {entry.kind === "income" ? "+" : "\u2212"}
            </span>
            <span className="sr-only">
              {t(entry.kind === "income" ? "kindIncome" : "kindExpense")}{" "}
            </span>
            <MoneyValue value={entry.amount} currency={entry.currency} />
          </p>
        }
      />
    </li>
  );
}

function TransferEnd({
  label,
  entry,
  account,
}: {
  label: string;
  entry: ReviewEntry;
  account?: AccountView;
}) {
  const recordDay = useRecordDay();
  const institution = findInstitution(account?.institutionId ?? null);
  const name = account?.nickname ?? label;
  const detail = [label, recordDay(entry.date), entry.description]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-subtle/60 px-3 py-2">
      <InstitutionMark
        size="sm"
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={accountIcon(account)}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-5 font-medium" title={name}>
          {name}
        </p>
        <p
          className="truncate text-xs leading-4 text-muted-foreground"
          title={detail}
        >
          {detail}
        </p>
      </div>
    </div>
  );
}

export function TransferCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const t = useTranslations("Review");
  const [outflow, inflow] = item.entries;
  if (!outflow || !inflow) return null;
  return (
    <li className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={TransactionsIcon} />
          <div className="min-w-0 flex-1">
            <p className="text-base leading-6 font-semibold tracking-tight">
              <MoneyValue value={outflow.amount} currency={outflow.currency} />
            </p>
            <p className="text-xs leading-4 text-muted-foreground">
              {t("transferApart", { days: Number(item.detail.daysApart ?? 0) })}
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <TransferEnd
            label={t("transferFrom")}
            entry={outflow}
            account={accounts.get(outflow.accountId)}
          />
          <TransferEnd
            label={t("transferTo")}
            entry={inflow}
            account={accounts.get(inflow.accountId)}
          />
        </div>
        <div className="mt-auto">
          <TransferActions
            itemKey={item.key}
            signature={item.signature}
            outflow={outflow}
            inflow={inflow}
          />
        </div>
      </Card>
    </li>
  );
}

export function DuplicateCard({
  item,
  accounts,
  origins,
}: {
  item: ReviewItem;
  accounts: Accounts;
  origins: Map<string, "manual" | "import" | "reconciliation">;
}) {
  const t = useTranslations("Review");
  const recordDay = useRecordDay();
  const merchant = item.detail.hypothesis === "merchant";
  const copy = item.entries.find((entry) => entry.id === item.detail.copyId);
  const copyRow = useId();
  return (
    <li className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={Copy} />
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-1 text-sm leading-5 font-semibold">
              {t(merchant ? "duplicateMerchant" : "duplicateIngestion")}
              <HelpPopover
                label={t(merchant ? "duplicateMerchant" : "duplicateIngestion")}
              >
                {t(
                  merchant ? "duplicateMerchantNote" : "duplicateIngestionNote",
                )}
              </HelpPopover>
            </h3>
          </div>
        </div>
        {merchant && (
          <Notice tone="warning" role="note">
            {t("duplicateMerchantWarning")}
          </Notice>
        )}
        <ul className={cn(inset, "rows overflow-hidden [--row-inset:0.75rem]")}>
          {item.entries.map((entry) => {
            const origin = origins.get(entry.id);
            const account = accounts.get(entry.accountId);
            return (
              <li key={entry.id}>
                <Link
                  href={`/app/transactions/${entry.id}`}
                  className="group flex min-h-11 min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <span
                    id={entry === copy ? copyRow : undefined}
                    className="min-w-0 flex-1"
                  >
                    <span className="block truncate text-[13px] leading-5 font-medium">
                      {entry.description || entry.payee || t("noDescription")}
                    </span>
                    <span className="block truncate text-xs leading-4 text-muted-foreground">
                      {entry === copy && (
                        <>
                          <strong className="font-semibold text-danger">
                            {t("duplicateCopy")}
                          </strong>
                          {" · "}
                        </>
                      )}
                      {[
                        // The origin first: it is what tells a repeated entry apart.
                        origin && t(`origin_${origin}`),
                        recordDay(entry.date),
                        account?.nickname,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-end text-[13px] font-semibold">
                    <MoneyValue
                      value={entry.amount}
                      currency={entry.currency}
                    />
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto">
          <DuplicateActions
            itemKey={item.key}
            signature={item.signature}
            count={item.entries.length}
            copy={copy ?? null}
            describedBy={copyRow}
          />
        </div>
      </Card>
    </li>
  );
}

export function BalanceDifferenceCard({
  item,
  accounts,
  openReconciliations,
}: {
  item: ReviewItem;
  accounts: Accounts;
  /** Open conference of each account: the card goes straight to it when there is one. */
  openReconciliations: Map<string, string>;
}) {
  const t = useTranslations("Review");
  const recordDay = useRecordDay();
  const accountId = String(item.detail.accountId);
  const account = accounts.get(accountId);
  const institution = findInstitution(account?.institutionId ?? null);
  const date = recordDay(String(item.detail.date));
  const difference = item.detail.difference;
  const beforeReference = difference === null;
  const open = openReconciliations.get(accountId);
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`review-balance-${accountId}`}
        href={
          beforeReference
            ? `/app/accounts/${accountId}`
            : open
              ? `/app/reconciliation/${open}`
              : `/app/reconciliation?accountId=${accountId}`
        }
        title={account?.nickname ?? t("accountFallback")}
        subtitle={institution?.name ?? ""}
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        icon={accountIcon(account)}
        primary={
          beforeReference ? (
            <p className="text-sm leading-5 font-medium">
              {t("beforeReference", {
                count: Number(item.detail.movements ?? 0),
              })}
            </p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {t("differenceOn", { date })}
              </p>
              <p className="mt-0.5 text-xl leading-7 font-semibold tracking-tight text-warning">
                <MoneyValue
                  value={String(difference)}
                  currency={account?.currency}
                />
              </p>
            </>
          )
        }
        footer={beforeReference && t("beforeReferenceStep", { date })}
      />
    </li>
  );
}

export function ImportCard({ item }: { item: ReviewItem }) {
  const t = useTranslations("Review");
  const batchId = String(item.detail.batchId);
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`review-import-${batchId}`}
        href={`/app/imports/${batchId}`}
        title={String(item.detail.fileName)}
        subtitle={t("importIncomplete", {
          count: Number(item.detail.rejected ?? 0),
        })}
        mark={<IconTile icon={FileWarning} tone="warning" />}
      />
    </li>
  );
}

export function RecurrenceCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const p = useTranslations("Plans");
  return (
    <li className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={Repeat} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm leading-5 font-semibold [overflow-wrap:anywhere]">
              {String(item.detail.name)}
            </h3>
            <p className="text-xs leading-4 text-muted-foreground">
              {p("suggestionDetail", {
                count: Number(item.detail.count ?? 0),
                day: Number(item.detail.dayOfMonth ?? 0),
              })}
            </p>
          </div>
          <p className="shrink-0 text-base leading-6 font-semibold tracking-tight">
            <MoneyValue
              value={String(item.detail.amount)}
              currency={accounts.get(String(item.detail.accountId))?.currency}
            />
          </p>
        </div>
        <div className="mt-auto">
          <RecurrenceSuggestionActions
            suggestion={String(item.detail.suggestion)}
            signature={item.signature}
            account={accounts.get(String(item.detail.accountId))}
            reviewHref="/app/review"
          />
        </div>
      </Card>
    </li>
  );
}
