"use client";

import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { type EntryView } from "@/modules/transactions/domain/ledger";
import type { CurrencyCode } from "@/modules/currencies/domain/fx";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { StateDot } from "@/components/financial/state-dot";
import { Fact, Facts } from "@/components/ui/facts";
import { LoadFailure } from "@/components/ui/load-failure";
import { useOpeningDates } from "@/lib/entity-selectors";
import { labelHref } from "../presentation/filters-query";
import { PayeeCard } from "./payee-card";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  EntryList,
  formatDay,
} from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { EntryDelete } from "@/modules/transactions/components/entry-delete";
import {
  LabelDisplay,
  LabelLink,
} from "@/modules/transactions/components/label-icon";
import { AttachmentsPanel } from "@/modules/transactions/components/attachments-panel";
import { RateForm } from "@/modules/transactions/components/rate-form";
import {
  TransferLinkAction,
  TransferUnlinkAction,
} from "@/modules/transactions/components/transfer-link";
import { daysInMonth } from "@/lib/calendar-date";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { payeeHref } from "../presentation/payee-href";
import { hasPayee } from "../read-models/payees";
import { EntryDetailSkeleton } from "./entry-detail-skeleton";
import { useEntryDetail } from "./entry-detail-query";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

export function EntryDetailClient({
  id,
  backQuery,
}: {
  id: string;
  backQuery: string;
}) {
  const query = useEntryDetail(id, backQuery);
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const l = useTranslations("Ledger");
  const accountT = useTranslations("AccountFlow");
  const openings = useOpeningDates();
  const locale = useLocale();
  const format = useFormatter();
  const missing = query.data?.missing === true;
  if (query.error || missing) {
    return (
      <>
        <PageHeader
          back={{ href: "/app/transactions", label: t("title") }}
          title={t(missing ? "entryNotFound" : "title")}
        />
        {missing ? (
          <Notice tone="warning" role="alert">
            {t("notFound")}
          </Notice>
        ) : (
          <LoadFailure title={l("entryLoadFailed")} onRetry={query.retry} />
        )}
      </>
    );
  }
  if (!query.data || query.data.missing) return <EntryDetailSkeleton />;
  const {
    entry,
    accounts: list,
    labels,
    legs: entryLegs,
    files,
    match,
    other,
    related,
    backHref,
  } = query.data.page;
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
    <li className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 py-2.5">
      <span className="min-w-0 flex-1 basis-40">
        <span className="block text-xs leading-4 text-muted-foreground">
          {caption}, {accountName(end.accountId)}
        </span>
        {href ? (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-[15px] leading-5 font-medium [overflow-wrap:anywhere] hover:text-primary pointer-fine:min-h-0"
          >
            {end.description}
          </Link>
        ) : (
          <span className="block text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
            {end.description}
          </span>
        )}
      </span>
      <span className="text-end text-[15px]">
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

  const relatedQuery = related && new URLSearchParams();
  if (relatedQuery && related.by === "payee")
    relatedQuery.set("q", related.name.slice(0, 160));
  else if (relatedQuery && related.by === "account")
    relatedQuery.set("accountId", entry.accountId);
  else if (relatedQuery && entry.categoryId && related?.month) {
    relatedQuery.set("categoryId", entry.categoryId);
    relatedQuery.set("from", `${related.month}-01`);
    const [year, month] = related.month.split("-").map(Number);
    relatedQuery.set("to", `${related.month}-${daysInMonth(year!, month!)}`);
  }

  const transfer = entry.kind === "transfer" && !entry.cardPayment;
  const outward =
    entry.kind === "expense" ||
    !!entry.cardPayment ||
    entry.direction === "out";
  const opening = openings.get(entry.accountId);
  const state =
    entry.status === "pending"
      ? "statePending"
      : opening && entry.date < opening
        ? "stateBefore"
        : "stateDone";
  const editForm = (
    <EntryForm
      entry={entry}
      accounts={list}
      labels={labels}
      returnQuery={back}
    />
  );
  const legFact = (leg: (typeof entryLegs)[number], label: string) => {
    const account = list.find((a) => a.id === leg.accountId);
    const institution = findInstitution(account?.institutionId ?? null);
    const foreign = leg.currency !== "BRL";
    return (
      <Fact
        key={leg.accountId}
        label={label}
        href={account && `/app/accounts/${account.id}`}
        hint={
          <>
            {entryLegs.length > 1 && formatDay(leg.date, locale)}
            {foreign && leg.converted.value !== null && (
              <span className="block">
                {x("rateApplied", {
                  rate: rateText(leg.converted.rate ?? ""),
                  date: formatDay(leg.converted.rateDate ?? "", locale),
                })}
                {leg.converted.source ? `, ${leg.converted.source}` : ""}
              </span>
            )}
          </>
        }
        aside={
          (entryLegs.length > 1 || foreign) && (
            <span className="block text-[15px] leading-5 font-medium">
              <MoneyValue value={leg.amount} currency={leg.currency} signed />
              {foreign && leg.converted.value !== null && (
                <span className="block text-[13px] leading-[1.125rem] font-normal text-muted-foreground">
                  <MoneyValue value={leg.converted.value} />
                </span>
              )}
            </span>
          )
        }
      >
        {account && (
          <InstitutionMark
            size="xs"
            accent={institution?.accent}
            secondaryAccent={institution?.secondaryAccent}
            logo={institution?.logo}
            icon={accountIcon(account)}
          />
        )}
        <span className="min-w-0">
          {account?.nickname ?? accountT("noInstitution")}
        </span>
      </Fact>
    );
  };

  return (
    <>
      <PageHeader
        back={{
          href: backHref,
          label: t(
            backHref.startsWith("/app/accounts/") ? "backToAccount" : "title",
          ),
        }}
        title={entry.description}
        actions={
          <>
            <div className="max-sm:hidden">
              <FormDialog
                title={t("edit")}
                triggerLabel={l("edit")}
                triggerIcon="pencil"
                triggerVariant="soft"
              >
                {editForm}
              </FormDialog>
            </div>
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
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_21.25rem] lg:grid-rows-[auto_1fr]">
        <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:pt-5.5 sm:pb-3.5">
          <p className="text-[15px] leading-6 text-muted-foreground">
            {l(transfer ? "movedOn" : outward ? "leftOn" : "enteredOn", {
              weekend: String(
                [0, 6].includes(
                  new Date(`${entry.date}T12:00:00Z`).getUTCDay(),
                ),
              ),
              date: format
                .dateTime(new Date(`${entry.date}T12:00:00Z`), {
                  dateStyle: "full",
                  timeZone: "UTC",
                })
                .replace("-feira", ""),
            })}
          </p>
          <p className="mt-0.5 text-[2.125rem] leading-10 font-bold tracking-tight sm:text-[2.75rem] sm:leading-12.5">
            <MoneyValue
              value={
                outward && !transfer && !entry.amount.startsWith("-")
                  ? `-${entry.amount}`
                  : entry.amount
              }
              currency={entry.currency}
              className="whitespace-normal!"
            />
          </p>
          <p className="mt-1.5 flex items-center gap-2 text-[15px] leading-5 text-muted-foreground">
            <StateDot state={entry.status === "pending" ? "plan" : "done"} />
            {l(state)}
          </p>
          {reconciled && (
            <p className="mt-1.5 flex items-center gap-1.5 text-sm leading-5 text-success">
              <ShieldCheck aria-hidden="true" className="size-4" />
              {x("reconciled")}
            </p>
          )}
          <Facts className="mt-3.5">
            {entryLegs.map((leg, index) =>
              legFact(
                leg,
                entryLegs.length > 1 ? l(index ? "to" : "from") : l("account"),
              ),
            )}
            {classifiable && !divided && (
              <Fact label={t("categoryId")} href={labelHref(category)}>
                {category ? (
                  <LabelDisplay label={category} />
                ) : (
                  <span className="text-warning">{t("uncategorized")}</span>
                )}
              </Fact>
            )}
            {entry.payee && (
              <Fact
                label={t("payee")}
                href={hasPayee(entry) ? payeeHref(entry.payee) : undefined}
                hint={renamedFrom && x("originalName", { name: renamedFrom })}
              >
                {entry.payee}
              </Fact>
            )}
            <Fact
              label={t("kind")}
              hint={
                moved && (
                  <>
                    {x(
                      entry.direction === "out"
                        ? "directionOut"
                        : "directionIn",
                    )}
                    . {x("kindNote")}
                  </>
                )
              }
            >
              {l("kindIn", {
                kind: t(`kindOne_${entry.kind}`),
                currency: entry.currency,
                name:
                  new Intl.DisplayNames(locale, { type: "currency" })
                    .of(entry.currency)
                    ?.toLocaleLowerCase(locale) ?? entry.currency,
              })}
            </Fact>
            {entry.origin.method && (
              <Fact
                label={x("method")}
                hint={
                  original.description !== entry.description &&
                  x("statementText", { text: original.description })
                }
              >
                {x(`method_${entry.origin.method}`)}
              </Fact>
            )}
            {tags.length > 0 && (
              <Fact label={t("tags")}>
                {tags.map((tag) => (
                  <LabelLink key={tag.id} label={tag} />
                ))}
              </Fact>
            )}
            {entry.notes && <Fact label={t("notes")}>{entry.notes}</Fact>}
          </Facts>
          {divided && (
            <section aria-labelledby="entry-splits" className="mt-3">
              <h2
                id="entry-splits"
                className="text-sm leading-5 text-muted-foreground"
              >
                {x("splitInto", { count: entry.splits!.length })}
              </h2>
              <ul>
                {entry.splits!.map((part) => (
                  <li
                    key={part.id}
                    className="flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-x-3 border-b border-divider py-2 text-[15px] leading-5 last:border-b-0"
                  >
                    <span className="min-w-0 flex-1 basis-40">
                      <LabelLink
                        label={labels.find(({ id }) => id === part.categoryId)}
                        className="font-medium"
                      />
                      {part.note && (
                        <span className="block text-[13px] leading-[1.125rem] text-muted-foreground [overflow-wrap:anywhere]">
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
                ))}
              </ul>
            </section>
          )}
          <div className="mt-2.5 grid sm:hidden [&>div>button]:w-full [&>div]:flex">
            <FormDialog
              title={t("edit")}
              triggerLabel={t("edit")}
              triggerIcon="pencil"
              triggerVariant="soft"
            >
              {editForm}
            </FormDialog>
          </div>
        </Card>
        <div className="min-w-0 space-y-3 max-lg:order-last sm:space-y-4 lg:row-span-2">
          {outflow && inflow && match && (
            <Panel
              title={x("transferHypothesis")}
              description={x("transferHypothesisNote")}
            >
              <ul className="divide-y divide-divider">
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
              actions={<TransferUnlinkAction id={entry.id} />}
            >
              <ul className="divide-y divide-divider">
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
        {related?.by === "payee" && hasPayee(entry) ? (
          <PayeeCard name={related.name} except={[entry.id]} />
        ) : (
          related &&
          relatedQuery && (
            <Panel
              className="min-w-0"
              title={
                related.by === "payee"
                  ? x("relatedPayee", { name: related.name })
                  : related.by === "account"
                    ? x("relatedAccount", { name: related.name })
                    : x("relatedCategory", {
                        name: related.name,
                        month: format.dateTime(
                          new Date(`${related.month}-15T12:00:00Z`),
                          { month: "long", timeZone: "UTC" },
                        ),
                      })
              }
              actions={
                <Button asChild variant="text" size="sm">
                  <Link
                    href={
                      related.by === "payee" && entry.payee && hasPayee(entry)
                        ? payeeHref(entry.payee)
                        : `/app/transactions?${relatedQuery}`
                    }
                  >
                    {x("relatedAll")}
                  </Link>
                </Button>
              }
            >
              <EntryList
                bare
                result={related.result}
                accounts={list}
                labels={labels}
                returnQuery=""
              />
            </Panel>
          )
        )}
      </div>
    </>
  );
}
