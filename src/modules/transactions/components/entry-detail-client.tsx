"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Link2, Scale, ShieldCheck, Sparkles, Unlink } from "lucide-react";
import {
  isCategorized,
  type EntryView,
} from "@/modules/transactions/domain/ledger";
import type { CurrencyCode } from "@/modules/currencies/domain/fx";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { formatDay } from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { EntryDelete } from "@/modules/transactions/components/entry-delete";
import { LabelDisplay } from "@/modules/transactions/components/label-icon";
import { AttachmentsPanel } from "@/modules/transactions/components/attachments-panel";
import { RateForm } from "@/modules/transactions/components/rate-form";
import {
  TransferLinkAction,
  TransferUnlinkAction,
} from "@/modules/transactions/components/transfer-link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { ServiceUnavailableAction } from "@/components/ui/service-unavailable";
import { Stat, StatGrid } from "@/components/ui/stat";
import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonEntryList,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton-client";
import {
  EntryDetailQueryError,
  useEntryDetailQuery,
} from "./entry-detail-query";

const tone = {
  income: "success",
  expense: "rose",
  transfer: "sky",
  adjustment: "warning",
  reimbursement: "neutral",
} as const;

function EntryDetailSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonLine size="xs" className="mb-1 w-28" />
      <SkeletonHeader
        title="w-64"
        actions={
          <>
            <SkeletonButton className="w-20" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="rounded-xl border border-divider p-4">
          <SkeletonLine size="xl" className="w-48" />
          <SkeletonLine className="mt-2 w-1/3" />
          <SkeletonLine className="mt-5 w-full" />
        </div>
        <SkeletonEntryList count={4} />
      </div>
    </PageSkeletonClient>
  );
}

export function EntryDetailClient({
  id,
  backQuery,
}: {
  id: string;
  backQuery: string;
}) {
  const query = useEntryDetailQuery(id, backQuery);
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const accountT = useTranslations("AccountFlow");
  const locale = useLocale();
  if (query.isError) {
    const missing =
      query.error instanceof EntryDetailQueryError &&
      query.error.status === 404;
    return (
      <div className="space-y-3">
        <PageHeader
          back={{ href: "/app/transactions", label: t("back") }}
          title={t(missing ? "entryNotFound" : "title")}
        />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
          {missing ? t("notFound") : t("loadError")}
          {!missing && (
            <>
              <br />
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={() => void query.refetch()}
              >
                {t("retry")}
              </button>
            </>
          )}
        </Notice>
      </div>
    );
  }
  if (!query.data) return <EntryDetailSkeleton />;
  const {
    entry,
    accounts: list,
    labels,
    legs: entryLegs,
    files,
    match,
    other,
    backHref,
  } = query.data;
  const back = backQuery;

  const accountName = (id: string) =>
    list.find((account) => account.id === id)?.nickname ??
    accountT("noInstitution");
  const category = labels.find((label) => label.id === entry.categoryId);
  const tags = entry.tagIds
    .map((id) => labels.find((label) => label.id === id))
    .filter((label): label is NonNullable<typeof label> => !!label);
  const moved = entry.kind === "adjustment" || entry.kind === "reimbursement";
  const divided = !!entry.splits?.length;
  const classifiable =
    (entry.kind === "income" || entry.kind === "expense") && !entry.cardPayment;
  const reconciled = !!entry.reconciliationId;
  const original = entry.origin.original;
  // A rule writes the readable name in the payee; the name from the source stays on the record.
  const renamedFrom =
    entry.ruleId && entry.payee && entry.payee !== original.payee
      ? original.payee || original.description
      : null;
  const withoutRate = entryLegs.filter((leg) => leg.converted.value === null);
  const rateText = (rate: string) =>
    locale.startsWith("pt") ? rate.replace(".", ",") : rate;

  const endRow = (
    end: Pick<
      EntryView,
      "id" | "description" | "accountId" | "date" | "amount" | "currency"
    >,
    caption: string,
    href?: string,
  ) => (
    <li className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 px-3 py-2">
      <span className="min-w-0 flex-1 basis-40">
        <span className="block text-xs leading-4 text-muted-foreground">
          {caption} · {accountName(end.accountId)}
        </span>
        {href ? (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-[13px] leading-5 font-medium [overflow-wrap:anywhere] hover:text-primary pointer-fine:min-h-0"
          >
            {end.description}
          </Link>
        ) : (
          <span className="block text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
            {end.description}
          </span>
        )}
      </span>
      <span className="text-end text-[13px]">
        <span className="block font-semibold">
          <MoneyValue value={end.amount} currency={end.currency} />
        </span>
        <span className="block text-xs leading-4 text-muted-foreground">
          {formatDay(end.date, locale)}
        </span>
      </span>
    </li>
  );

  const outflow =
    match && other && (entry.id === match.outflowId ? entry : other);
  const inflow =
    match && other && (entry.id === match.inflowId ? entry : other);

  return (
    <>
      <PageHeader
        back={{
          href: backHref,
          label: t(
            backHref.startsWith("/app/accounts/") ? "backToAccount" : "back",
          ),
        }}
        title={entry.description}
        actions={
          <>
            <FormDialog
              title={t("edit")}
              triggerLabel={t("edit")}
              triggerIcon="pencil"
              triggerVariant="outline"
              size="lg"
            >
              <EntryForm
                entry={entry}
                accounts={list}
                labels={labels}
                returnQuery={back}
              />
            </FormDialog>
            <EntryDelete
              id={entry.id}
              version={entry.version}
              reconciled={reconciled}
              merged={!!entry.mergedFrom}
              backHref={backHref}
            />
          </>
        }
      />
      {entry.cardPayment && (
        <Notice className="mb-3">
          {t("cardPaymentNote")}{" "}
          <Link
            className="font-medium underline"
            href={`/app/cards/${entry.cardPayment.cardId}`}
          >
            {t("cardPaymentLink", { cycle: entry.cardPayment.cycle })}
          </Link>
        </Notice>
      )}
      {withoutRate.length > 0 && (
        <Notice tone="warning" role="note" className="mb-3 sm:items-center">
          <span className="me-2">{x("noRateNote")}</span>
          <FormDialog
            title={x("rateTitle")}
            triggerLabel={x("rateAction")}
            triggerVariant="outline"
            triggerSize="sm"
            triggerIcon="none"
          >
            <RateForm
              currencies={[
                ...new Set<CurrencyCode>(
                  withoutRate.map((leg) => leg.currency),
                ),
              ]}
              date={withoutRate[0]!.date}
            />
          </FormDialog>
        </Notice>
      )}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card className="min-w-0 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={tone[entry.kind]}>{t(entry.kind)}</Badge>
            {moved && (
              <Badge>
                {x(entry.direction === "out" ? "directionOut" : "directionIn")}
              </Badge>
            )}
            <Badge tone={entry.status === "pending" ? "warning" : "neutral"}>
              {t(entry.status)}
            </Badge>
            {reconciled && (
              <Badge tone="success">
                <ShieldCheck aria-hidden="true" />
                {x("reconciled")}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">
              {entry.currency}
            </span>
          </div>
          <p className="mt-2 text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
            <MoneyValue
              value={entry.amount}
              currency={entry.currency}
              className="whitespace-normal!"
            />
          </p>
          <p className="break-words text-[13px] text-muted-foreground">
            {entry.description}
          </p>
          {moved && (
            <p className="mt-1 flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
              <Scale aria-hidden="true" className="mt-px size-3.5 shrink-0" />
              {x("kindNote")}
            </p>
          )}
          <ul className="mt-3 divide-y divide-divider rounded-lg border border-divider">
            {entryLegs.map((leg) => {
              const account = list.find((a) => a.id === leg.accountId);
              const institution = account
                ? findInstitution(account.institutionId)
                : undefined;
              return (
                <li
                  key={leg.accountId}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2"
                >
                  {account && (
                    <span className="flex min-w-0 items-center gap-2">
                      <InstitutionMark
                        size="sm"
                        accent={institution?.accent}
                        secondaryAccent={institution?.secondaryAccent}
                        logo={institution?.logo}
                      />
                      <span className="min-w-0">
                        <Link
                          href={`/app/accounts/${account.id}`}
                          className="inline-flex min-h-11 items-center break-words text-[13px] font-medium hover:text-primary pointer-fine:min-h-0"
                        >
                          {account.nickname}
                        </Link>
                        <span className="block text-xs leading-4 text-muted-foreground">
                          {institution?.name ?? accountT("noInstitution")}
                        </span>
                      </span>
                    </span>
                  )}
                  <span className="min-w-0 text-end text-[13px]">
                    <span className="block font-semibold">
                      <MoneyValue value={leg.amount} currency={leg.currency} />
                    </span>
                    {leg.currency !== "BRL" && leg.converted.value !== null && (
                      <span className="block text-xs leading-4 text-muted-foreground">
                        ≈ <MoneyValue value={leg.converted.value} /> ·{" "}
                        {x("rateApplied", {
                          rate: rateText(leg.converted.rate ?? ""),
                          date: formatDay(leg.converted.rateDate ?? "", locale),
                        })}
                        {leg.converted.source
                          ? ` · ${leg.converted.source}`
                          : ""}
                      </span>
                    )}
                    <span className="block text-xs leading-4 text-muted-foreground">
                      {formatDay(leg.date, locale)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
          <StatGrid className="mt-3 sm:grid-cols-2">
            {classifiable && !divided && (
              <Stat
                label={t("categoryId")}
                hint={
                  !isCategorized(entry) ? (
                    <ServiceUnavailableAction
                      service="ai"
                      size="sm"
                      className="mt-1"
                      label={x("aiSuggest")}
                      icon={<Sparkles aria-hidden="true" />}
                    />
                  ) : undefined
                }
              >
                {category ? (
                  <LabelDisplay label={category} />
                ) : (
                  <span className="text-warning">{t("uncategorized")}</span>
                )}
              </Stat>
            )}
            {tags.length > 0 && (
              <Stat label={t("tags")}>
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {tags.map((tag) => (
                    <LabelDisplay key={tag.id} label={tag} />
                  ))}
                </span>
              </Stat>
            )}
            {entry.payee && (
              <Stat
                label={t("payee")}
                className="break-words"
                hint={
                  renamedFrom
                    ? x("originalName", { name: renamedFrom })
                    : undefined
                }
              >
                {entry.payee}
              </Stat>
            )}
            {entry.notes && (
              <Stat label={t("notes")} className="break-words">
                {entry.notes}
              </Stat>
            )}
          </StatGrid>
          {divided && (
            <section aria-labelledby="entry-splits" className="mt-3">
              <h2
                id="entry-splits"
                className="text-xs leading-4 text-muted-foreground"
              >
                {x("splitInto", { count: entry.splits!.length })}
              </h2>
              <ul className="mt-1 divide-y divide-divider rounded-lg border border-divider">
                {entry.splits!.map((part) => {
                  const label = labels.find(
                    (item) => item.id === part.categoryId,
                  );
                  return (
                    <li
                      key={part.id}
                      className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-[13px] leading-5"
                    >
                      <span className="min-w-0 flex-1 basis-40">
                        {label ? (
                          <LabelDisplay label={label} className="font-medium" />
                        ) : (
                          <span className="font-medium text-warning">
                            {t("uncategorized")}
                          </span>
                        )}
                        {part.note && (
                          <span className="block text-xs leading-4 break-words text-muted-foreground">
                            {part.note}
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">
                        <MoneyValue
                          value={part.amount}
                          currency={entry.currency}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </Card>
        <div className="min-w-0 space-y-3">
          {outflow && inflow && match && (
            <Panel
              title={x("transferHypothesis")}
              description={x("transferHypothesisNote")}
              icon={Link2}
              tone="sky"
            >
              <ul className="divide-y divide-divider rounded-lg border border-divider">
                {endRow(
                  outflow,
                  x("transferOutEnd"),
                  outflow.id === entry.id
                    ? undefined
                    : `/app/transactions/${outflow.id}`,
                )}
                {endRow(
                  inflow,
                  x("transferInEnd"),
                  inflow.id === entry.id
                    ? undefined
                    : `/app/transactions/${inflow.id}`,
                )}
              </ul>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-4 text-muted-foreground">
                  {x("transferDays", { days: match.daysApart })}
                </p>
                <TransferLinkAction
                  outflowId={outflow.id}
                  outflowVersion={outflow.version}
                  inflowId={inflow.id}
                  inflowVersion={inflow.version}
                  returnQuery={back}
                />
              </div>
            </Panel>
          )}
          {entry.mergedFrom && entry.mergedEnd && (
            <Panel
              title={x("transferMerged")}
              description={x("transferMergedNote")}
              icon={Unlink}
              tone="sky"
              actions={<TransferUnlinkAction id={entry.id} />}
            >
              <ul className="divide-y divide-divider rounded-lg border border-divider">
                {endRow(
                  {
                    id: entry.id,
                    accountId: entry.accountId,
                    date: entry.date,
                    amount: entry.mergedFrom.amount,
                    currency: entry.mergedFrom.currency,
                    description: entry.mergedFrom.description,
                  },
                  x("transferOutEnd"),
                )}
                {endRow(entry.mergedEnd, x("transferInEnd"))}
              </ul>
            </Panel>
          )}
          <AttachmentsPanel
            entryId={entry.id}
            initial={files.map(({ id, fileName, contentType, size }) => ({
              id,
              fileName,
              contentType,
              size,
            }))}
          />
        </div>
      </div>
    </>
  );
}
