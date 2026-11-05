import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import {
  ArrowLeftRight,
  ChevronRight,
  Copy,
  FileWarning,
  Repeat,
} from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Card } from "@/components/ui/card";
import { CollectionCard } from "@/components/ui/collection-card";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { formatDay } from "@/modules/transactions/components/entry-list";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { ReviewItem } from "../application/review";
import { DismissButton, TransferActions } from "./review-actions";

type Accounts = Map<string, AccountView>;
type ReviewEntry = ReviewItem["entries"][number];

/** Item resolved elsewhere: the card is the link, so the only decision is opening it. */
export async function UncategorizedCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const t = await getTranslations("Review");
  const locale = await getLocale();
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
        subtitle={[
          formatDay(entry.date, locale),
          account?.nickname,
          t(entry.kind === "income" ? "kindIncome" : "kindExpense"),
        ]
          .filter(Boolean)
          .join(" · ")}
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
        primary={
          <p className="text-base leading-6 font-semibold tracking-tight [overflow-wrap:anywhere]">
            <MoneyValue
              value={entry.amount}
              currency={entry.currency}
              className="whitespace-normal!"
            />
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
  locale,
}: {
  label: string;
  entry: ReviewEntry;
  account?: AccountView;
  locale: string;
}) {
  const institution = findInstitution(account?.institutionId ?? null);
  return (
    <div className="flex min-w-0 items-start gap-2.5 rounded-lg bg-subtle/60 px-3 py-2">
      <InstitutionMark
        size="sm"
        accent={institution?.accent}
        secondaryAccent={institution?.secondaryAccent}
        logo={institution?.logo}
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-4 text-muted-foreground">{label}</p>
        <p className="text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
          {account?.nickname ?? label}
        </p>
        <p className="text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
          {formatDay(entry.date, locale)}
          {entry.description && ` · ${entry.description}`}
        </p>
      </div>
    </div>
  );
}

export async function TransferCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const t = await getTranslations("Review");
  const locale = await getLocale();
  const [outflow, inflow] = item.entries;
  if (!outflow || !inflow) return null;
  return (
    <li className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <IconTile icon={ArrowLeftRight} tone="sky" />
          <div className="min-w-0 flex-1">
            <p className="text-base leading-6 font-semibold tracking-tight [overflow-wrap:anywhere]">
              <MoneyValue
                value={outflow.amount}
                currency={outflow.currency}
                className="whitespace-normal!"
              />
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
            locale={locale}
          />
          <TransferEnd
            label={t("transferTo")}
            entry={inflow}
            account={accounts.get(inflow.accountId)}
            locale={locale}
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

export async function DuplicateCard({
  item,
  accounts,
  origins,
}: {
  item: ReviewItem;
  accounts: Accounts;
  origins: Map<string, "manual" | "import" | "reconciliation">;
}) {
  const t = await getTranslations("Review");
  const locale = await getLocale();
  const merchant = item.detail.hypothesis === "merchant";
  return (
    <li className="min-w-0">
      <Card className="flex h-full min-w-0 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <IconTile icon={Copy} tone={merchant ? "amber" : "rose"} />
          <div className="min-w-0 flex-1">
            <h3 className="text-sm leading-5 font-semibold">
              {t(merchant ? "duplicateMerchant" : "duplicateIngestion")}
            </h3>
            <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
              {t(merchant ? "duplicateMerchantNote" : "duplicateIngestionNote")}
            </p>
          </div>
        </div>
        {merchant && (
          <Notice tone="warning" role="note">
            {t("duplicateMerchantWarning")}
          </Notice>
        )}
        <ul className="divide-y divide-divider overflow-hidden rounded-lg border border-divider">
          {item.entries.map((entry) => {
            const origin = origins.get(entry.id);
            const account = accounts.get(entry.accountId);
            return (
              <li key={entry.id}>
                <Link
                  href={`/app/transactions/${entry.id}`}
                  className="group flex min-h-11 min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {entry.description || entry.payee || t("noDescription")}
                    </span>
                    <span className="block text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]">
                      {[
                        formatDay(entry.date, locale),
                        account?.nickname,
                        origin && t(`origin_${origin}`),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="max-w-[45%] shrink-0 text-end text-[13px] font-semibold [overflow-wrap:anywhere]">
                    <MoneyValue
                      value={entry.amount}
                      currency={entry.currency}
                      className="whitespace-normal!"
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
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="min-w-0 flex-1 basis-40 text-xs leading-4 text-muted-foreground">
            {t("duplicateOpenHint")}
          </p>
          <DismissButton
            itemKey={item.key}
            signature={item.signature}
            label={t("duplicateKeep", { count: item.entries.length })}
          />
        </div>
      </Card>
    </li>
  );
}

export async function BalanceDifferenceCard({
  item,
  accounts,
  openReconciliations,
}: {
  item: ReviewItem;
  accounts: Accounts;
  /** Open conference of each account: the card goes straight to it when there is one. */
  openReconciliations: Map<string, string>;
}) {
  const t = await getTranslations("Review");
  const locale = await getLocale();
  const accountId = String(item.detail.accountId);
  const account = accounts.get(accountId);
  const institution = findInstitution(account?.institutionId ?? null);
  const date = formatDay(String(item.detail.date), locale);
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
        primary={
          beforeReference ? (
            <p className="text-sm leading-5 font-medium">
              {t("beforeReference", {
                count: Number(item.detail.movements ?? 0),
                date,
              })}
            </p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {t("differenceOn", { date })}
              </p>
              <p className="mt-0.5 text-xl leading-7 font-semibold tracking-tight text-warning [overflow-wrap:anywhere]">
                <MoneyValue
                  value={String(difference)}
                  currency={account?.currency}
                  className="whitespace-normal!"
                />
              </p>
            </>
          )
        }
        footer={t(beforeReference ? "beforeReferenceStep" : "differenceStep")}
      />
    </li>
  );
}

export async function ImportCard({ item }: { item: ReviewItem }) {
  const t = await getTranslations("Review");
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
        primary={
          <p className="text-[13px] leading-5 text-muted-foreground">
            {t("importStep")}
          </p>
        }
      />
    </li>
  );
}

export async function RecurrenceCard({ item }: { item: ReviewItem }) {
  const t = await getTranslations("Review");
  return (
    <li className="min-w-0">
      <CollectionCard
        id={`review-${encodeURIComponent(item.key)}`}
        href="/app/planning/agenda"
        title={String(item.detail.name)}
        subtitle={t("recurrenceCount", {
          count: Number(item.detail.count ?? 0),
        })}
        mark={<IconTile icon={Repeat} tone="primary" />}
        primary={
          <p className="text-base leading-6 font-semibold tracking-tight [overflow-wrap:anywhere]">
            <MoneyValue
              value={String(item.detail.amount)}
              className="whitespace-normal!"
            />
          </p>
        }
        footer={t("recurrenceStep")}
      />
    </li>
  );
}
