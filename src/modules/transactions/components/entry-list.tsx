import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Scale,
  SearchX,
  ShieldCheck,
  Split,
  Undo2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { LabelIcon } from "./label-icon";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { cn } from "@/lib/utils";
import type { Ledger } from "../application/ledger";
import {
  legs as entryLegs,
  type EntrySplit,
  type EntryView,
  type Label,
} from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { SelectableLeading } from "./batch-edit";
import { MoneyValue } from "./money-value";

type MinimalEntryListItem = Pick<
  EntryView,
  | "id"
  | "kind"
  | "amount"
  | "currency"
  | "accountId"
  | "destinationAccountId"
  | "date"
  | "destinationDate"
  | "destinationAmount"
  | "destinationCurrency"
  | "description"
  | "payee"
  | "categoryId"
  | "tagIds"
  | "status"
  | "direction"
> & {
  splits?: Array<Pick<EntrySplit, "categoryId">> | null;
  cardPayment?: EntryView["cardPayment"] | boolean;
  reconciliationId?: EntryView["reconciliationId"] | boolean;
};

export function formatDay(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    dateStyle: "medium",
  }).format(new Date(`${value}T00:00:00Z`));
}

export function EntryList({
  result,
  accounts,
  labels,
  contextAccountId,
  returnQuery,
  selectable = false,
}: {
  result: Pick<
    Awaited<ReturnType<Ledger["query"]>>,
    "evidence" | "pending" | "unconverted" | "filters"
  > & { entries: Array<EntryView | MinimalEntryListItem> };
  accounts: Pick<AccountView, "id" | "nickname" | "institutionId">[];
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  /** Inside one account's page the account itself is not repeated on every row. */
  contextAccountId?: string;
  returnQuery?: string;
  /** Rows join a surrounding BatchSelection. */
  selectable?: boolean;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const labelById = new Map(labels.map((label) => [label.id, label]));
  // Foreign legs without a rate stay out of the totals, but their rows still show them.
  const legs = [...result.evidence, ...result.pending, ...result.unconverted];
  const detailQuery = returnQuery ?? filtersQuery(result.filters).toString();

  if (result.entries.length === 0)
    return (
      <EmptyState
        icon={SearchX}
        heading="p"
        title={t("emptyTitle")}
        description={t("empty")}
      />
    );
  return (
    <ul className="divide-y divide-divider overflow-hidden rounded-xl border border-divider bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
      {result.entries.map((entry) => {
        const shownLegs = legs.filter((leg) => leg.entryId === entry.id);
        const itemLegs = shownLegs.length ? shownLegs : entryLegs(entry);
        const visibleLeg = itemLegs.length === 1 ? itemLegs[0] : undefined;
        const date = visibleLeg?.date ?? entry.date;
        // The record's own currency comes first; the conversion only accompanies it.
        const currency = visibleLeg?.currency ?? entry.currency;
        const amount =
          (visibleLeg && "originalAmount" in visibleLeg
            ? visibleLeg.originalAmount
            : visibleLeg?.amount) ?? entry.amount;
        const foreign = currency !== "BRL";
        const converted =
          foreign && visibleLeg && "rate" in visibleLeg && visibleLeg.rate
            ? visibleLeg.amount
            : null;
        const reconciled = !!entry.reconciliationId;
        const moved =
          entry.kind === "adjustment" || entry.kind === "reimbursement";
        const divided = Boolean(entry.splits?.length);
        const categorized = entry.splits?.length
          ? entry.splits.every((part) => part.categoryId !== null)
          : entry.categoryId !== null;
        const category = entry.categoryId
          ? labelById.get(entry.categoryId)
          : undefined;
        const tags = entry.tagIds
          .map((id) => labelById.get(id)?.name)
          .filter(Boolean)
          .join(", ");
        const icon =
          entry.kind === "transfer" ? (
            <IconTile icon={ArrowLeftRight} tone="sky" />
          ) : entry.kind === "income" ? (
            <IconTile icon={ArrowDownLeft} tone="success" />
          ) : entry.kind === "adjustment" ? (
            <IconTile icon={Scale} tone="amber" />
          ) : entry.kind === "reimbursement" ? (
            <IconTile icon={Undo2} tone="teal" />
          ) : category ? (
            <span
              aria-hidden="true"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted-foreground"
            >
              <LabelIcon
                icon={category.icon ?? defaultLabelIcon(category.type)}
              />
            </span>
          ) : (
            <IconTile icon={ArrowUpRight} tone="rose" />
          );
        const description = (
          <span
            title={entry.description}
            className="line-clamp-2 min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere] group-hover:underline"
          >
            {entry.description}
          </span>
        );
        const status = entry.status === "pending" && (
          <Badge id={`entry-status-${entry.id}`} tone="warning">
            {t(entry.status)}
          </Badge>
        );
        const conciliated = reconciled && (
          <Badge id={`entry-reconciled-${entry.id}`} tone="success">
            <ShieldCheck aria-hidden="true" />
            {x("reconciled")}
          </Badge>
        );
        const classification = (
          <>
            {moved && (
              <span className="min-w-0">
                {x("kindWithDirection", {
                  kind: t(entry.kind),
                  direction: x(
                    entry.direction === "out" ? "directionOut" : "directionIn",
                  ),
                })}
              </span>
            )}
            {divided && (
              <span
                className={cn(
                  "inline-flex min-w-0 items-center gap-1",
                  !categorized && "font-medium text-warning",
                )}
              >
                <Split aria-hidden="true" className="size-3 shrink-0" />
                {x("splitInto", { count: entry.splits!.length })}
              </span>
            )}
            {(entry.kind === "income" || entry.kind === "expense") &&
              !entry.cardPayment &&
              !divided && (
                <span
                  title={category?.name ?? t("uncategorized")}
                  className={cn(
                    "min-w-0 truncate",
                    !category && "font-medium text-warning",
                  )}
                >
                  {category?.name ?? t("uncategorized")}
                </span>
              )}
            {entry.payee && (
              <span
                className="min-w-0 max-w-full truncate sm:max-w-56"
                title={entry.payee}
              >
                <span className="sr-only">{t("payee")}: </span>
                {entry.payee}
              </span>
            )}
            {tags && (
              <span
                className="min-w-0 max-w-full truncate sm:max-w-56"
                title={tags}
              >
                <span className="sr-only">{t("tags")}: </span>
                {tags}
              </span>
            )}
          </>
        );
        const value = (
          <>
            <p
              className={cn(
                "text-[13px] leading-5 font-semibold tabular-nums [overflow-wrap:anywhere]",
                entry.kind === "income" && "text-success",
                entry.kind === "transfer" && "text-muted-foreground",
              )}
            >
              <MoneyValue
                value={amount}
                currency={currency}
                className="whitespace-normal!"
              />
            </p>
            {converted && (
              <p className="text-xs leading-4 whitespace-nowrap text-muted-foreground">
                ≈ <MoneyValue value={converted} />
              </p>
            )}
            {foreign && !converted && visibleLeg && (
              <p className="text-xs leading-4 font-medium whitespace-nowrap text-warning">
                {x("noRate")}
              </p>
            )}
            <time
              dateTime={date}
              className="block text-xs leading-4 whitespace-nowrap text-muted-foreground"
            >
              {formatDay(date, locale)}
            </time>
          </>
        );
        const accountLine = (
          id: string,
          label: "accountId" | "destinationAccountId",
          Arrow?: typeof ArrowRight,
        ) => {
          const account = accountById.get(id);
          if (!account) return null;
          const institution = findInstitution(account.institutionId);
          return (
            <span key={id} className="flex min-w-0 items-center gap-1">
              {Arrow && (
                <Arrow aria-hidden="true" className="me-0.5 size-3 shrink-0" />
              )}
              {entry.kind === "transfer" && (
                <span className="sr-only">{t(label)}: </span>
              )}
              <InstitutionMark
                size="xs"
                accent={institution?.accent}
                secondaryAccent={institution?.secondaryAccent}
                logo={institution?.logo}
              />
              <span className="min-w-0 truncate" title={account.nickname}>
                {account.nickname}
              </span>
            </span>
          );
        };
        const describedBy = `entry-meta-${entry.id} entry-value-${entry.id}${entry.status === "pending" ? ` entry-status-${entry.id}` : ""}${reconciled ? ` entry-reconciled-${entry.id}` : ""}`;
        const href = `/app/transactions/${entry.id}?${detailQuery}`;

        // Inside an account's page only the other side of a transfer adds information.
        const outgoing = entry.accountId === contextAccountId;
        const counterpart =
          entry.kind === "transfer"
            ? outgoing
              ? entry.destinationAccountId
              : entry.accountId
            : null;
        return (
          <li
            key={entry.id}
            className="group relative grid min-w-0 grid-cols-[2rem_minmax(0,1fr)_fit-content(50%)] items-start gap-x-3 gap-y-1 px-3 py-3 transition-colors hover:bg-subtle/50 has-[input:checked]:bg-primary-soft/40 sm:grid-cols-[2rem_minmax(0,1fr)_fit-content(40%)_1rem] sm:px-4"
          >
            <div className="row-span-2">
              {selectable ? (
                <SelectableLeading id={entry.id} label={entry.description}>
                  {icon}
                </SelectableLeading>
              ) : (
                icon
              )}
            </div>
            <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 sm:col-span-1">
              <Link
                href={href}
                aria-label={entry.description}
                aria-describedby={describedBy}
                className="min-w-0 after:absolute after:inset-0 after:ring-primary after:ring-inset focus-visible:outline-none focus-visible:after:ring-2"
              >
                {description}
              </Link>
              {status}
              {conciliated}
            </div>
            <div
              id={`entry-meta-${entry.id}`}
              className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs leading-4 text-muted-foreground"
            >
              <span className="sr-only">{t(entry.kind)}</span>
              {contextAccountId
                ? counterpart &&
                  accountLine(
                    counterpart,
                    outgoing ? "destinationAccountId" : "accountId",
                    outgoing ? ArrowRight : ArrowLeft,
                  )
                : itemLegs.map((leg, index) =>
                    accountLine(
                      leg.accountId,
                      leg.accountId === entry.accountId
                        ? "accountId"
                        : "destinationAccountId",
                      index > 0 ? ArrowRight : undefined,
                    ),
                  )}
              {classification}
            </div>
            <div
              id={`entry-value-${entry.id}`}
              className="col-start-3 row-start-2 min-w-0 text-end sm:row-span-2 sm:row-start-1"
            >
              {value}
            </div>
            <ChevronRight
              aria-hidden="true"
              className="col-start-4 row-span-2 row-start-1 hidden size-4 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none sm:block"
            />
          </li>
        );
      })}
    </ul>
  );
}
