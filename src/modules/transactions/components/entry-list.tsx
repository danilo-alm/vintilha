import Link from "next/link";
import { SearchX, ShieldCheck, Split } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import {
  BalanceIcon,
  IncomeIcon,
  InvoiceIcon,
  TransactionsIcon,
} from "@/components/icons";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MotionList } from "@/components/ui/motion-list";
import { todayInBrazil } from "@/lib/brazil-date";
import { useGradualList } from "@/lib/use-gradual-list";
import { cn } from "@/lib/utils";
import type { AccountView } from "@/modules/accounts/domain/account";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import type { Ledger } from "../application/ledger";
import type { EntrySplit, EntryView, Label } from "../domain/ledger";
import { defaultLabelIcon } from "../domain/label-icon";
import { ledgerRows } from "../read-models/ledger-rows";
import { SelectableLeading } from "./batch-edit";
import { LabelIcon } from "./label-icon";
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
  origin?: Pick<EntryView["origin"], "method">;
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

/**
 * The movements by day, the day written once in the margin. From 40rem of its own width on, the
 * category and the account have columns; below it the category is its icon.
 */
export function EntryList({
  result,
  accounts,
  labels,
  contextAccountId,
  returnQuery,
  selectable = false,
  gradualKey,
  bare = false,
}: {
  result: Pick<
    Awaited<ReturnType<Ledger["query"]>>,
    "evidence" | "pending" | "unconverted" | "filters"
  > & { entries: Array<EntryView | MinimalEntryListItem> };
  accounts: Pick<AccountView, "id" | "nickname" | "institutionId" | "type">[];
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  /** Inside one account's page the account itself is not repeated on every row. */
  contextAccountId?: string;
  returnQuery?: string;
  /** Rows join a surrounding BatchSelection. */
  selectable?: boolean;
  /**
   * Shows a long list in steps, and names the list so that coming back to it finds as many rows as
   * were open. What it totals and selects is always the whole result.
   */
  gradualKey?: string;
  /** Without its own card, inside another one. */
  bare?: boolean;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const labelById = new Map(labels.map((label) => [label.id, label]));
  const detailQuery = returnQuery ?? filtersQuery(result.filters).toString();
  const rows = ledgerRows(result.entries, [
    ...result.evidence,
    ...result.pending,
    // Foreign legs without a rate stay out of the totals, but their rows still show them.
    ...result.unconverted,
  ]);
  const { shown, left, show, setButton } = useGradualList(rows, gradualKey);

  if (rows.length === 0)
    return (
      <EmptyState
        icon={SearchX}
        heading="p"
        title={t("emptyTitle")}
        description={t("empty")}
      />
    );
  const part = (date: string, options: Record<string, string>) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  const thisYear = todayInBrazil().slice(0, 4);
  // In a single month the weekday says more than the month, which is already the title.
  const oneMonth = rows.every(
    ({ date }) => date.slice(0, 7) === rows[0]!.date.slice(0, 7),
  );
  const under = (date: string) => {
    if (oneMonth)
      return (
        <>
          <span className="hidden @min-[40rem]:inline">
            {part(date, { weekday: "long" }).replace("-feira", "")}
          </span>
          <span className="@min-[40rem]:hidden">
            {part(date, { weekday: "short" }).replace(".", "")}
          </span>
        </>
      );
    return `${part(date, { month: "short" }).replace(".", "")}${date.startsWith(thisYear) ? "" : ` ${date.slice(2, 4)}`}`;
  };
  const name = (id: string | null) =>
    (id && accountById.get(id)?.nickname) || null;

  const list = (
    <MotionList of={detailQuery} className="@container">
      {shown.map((row) => {
        const { entry, date } = row;
        const transfer = entry.kind === "transfer" && !entry.cardPayment;
        const moved =
          entry.kind === "adjustment" || entry.kind === "reimbursement";
        const divided = Boolean(entry.splits?.length);
        const category = entry.categoryId
          ? labelById.get(entry.categoryId)
          : undefined;
        const missing =
          !transfer &&
          !moved &&
          !entry.cardPayment &&
          (divided
            ? entry.splits!.some((split) => split.categoryId === null)
            : !category);
        const icon = transfer ? (
          <TransactionsIcon />
        ) : entry.cardPayment ? (
          <InvoiceIcon />
        ) : moved ? (
          <BalanceIcon />
        ) : divided ? (
          <Split />
        ) : category ? (
          <LabelIcon icon={category.icon ?? defaultLabelIcon(category.type)} />
        ) : entry.kind === "income" ? (
          <IncomeIcon />
        ) : (
          <LabelIcon icon="uncategorized" />
        );
        const classification = entry.cardPayment
          ? t("cardPaymentLabel")
          : moved
            ? x("kindWithDirection", {
                kind: t(`kindOne_${entry.kind}`),
                direction: x(
                  entry.direction === "out" ? "directionOut" : "directionIn",
                ),
              })
            : divided
              ? x("splitInto", { count: entry.splits!.length })
              : (category?.name ?? t("uncategorized"));
        // Inside an account's page only the other side of a transfer adds information.
        const outgoing = entry.accountId === contextAccountId;
        const from = name(entry.accountId);
        const to = name(entry.destinationAccountId);
        const route = !transfer
          ? null
          : contextAccountId
            ? outgoing
              ? to && x("transferTo", { to })
              : from && x("transferFrom", { from })
            : from && to
              ? x("transferBetween", { from, to })
              : (from ?? to);
        // Where there is no column for it, only where the money went.
        const shortRoute =
          route && !contextAccountId && from && to
            ? x("transferTo", { to })
            : route;
        const tags = entry.tagIds
          .map((id) => labelById.get(id)?.name)
          .filter(Boolean)
          .join(", ");
        const reconciled = !!entry.reconciliationId;
        const payee =
          entry.payee && entry.payee !== entry.description ? entry.payee : null;
        const describedBy = `entry-meta-${entry.id} entry-value-${entry.id} entry-when-${entry.id}${entry.status === "pending" ? ` entry-status-${entry.id}` : ""}${reconciled ? ` entry-reconciled-${entry.id}` : ""}`;
        const account = !contextAccountId && !transfer && from;
        const extra = [
          entry.origin?.method && x(`method_${entry.origin.method}`),
          tags,
        ].filter(Boolean);
        return (
          <li
            key={entry.id}
            data-opens-day={row.opensDay || undefined}
            className="group/entry relative flex min-w-0 border-divider transition-colors not-first:data-opens-day:border-t hover:bg-subtle/60 has-[input:checked]:bg-primary-soft/40"
          >
            <time
              id={`entry-when-${entry.id}`}
              dateTime={date}
              className={cn(
                "w-11.5 shrink-0 py-2",
                contextAccountId ? "@min-[40rem]:w-22" : "@min-[40rem]:w-27",
              )}
            >
              <span className={cn(!row.opensDay && "sr-only")}>
                <span className="block text-xl leading-6 font-semibold tabular-nums">
                  {Number(date.slice(8))}
                </span>
                <span className="block text-[13px] leading-4 text-muted-foreground">
                  {under(date)}
                </span>
              </span>
            </time>
            <div
              className={cn(
                "flex min-h-13 min-w-0 flex-1 items-center gap-x-3 py-2",
                !row.opensDay && "border-t border-divider",
              )}
            >
              <SelectableLeading
                enabled={selectable}
                id={entry.id}
                label={entry.description}
                className="@min-[40rem]:hidden"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex w-5 shrink-0 justify-center [&_svg]:size-5",
                    missing && "text-warning",
                  )}
                >
                  {icon}
                </span>
              </SelectableLeading>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                  <Link
                    href={`/app/transactions/${entry.id}?${detailQuery}`}
                    aria-label={entry.description}
                    aria-describedby={describedBy}
                    className="line-clamp-2 min-w-0 text-[15px] leading-5 font-medium [overflow-wrap:anywhere] transition-colors group-hover/entry:text-primary after:absolute after:inset-0 after:ring-primary after:ring-inset focus-visible:outline-none focus-visible:after:ring-2"
                  >
                    {entry.description}
                  </Link>
                  {entry.status === "pending" && (
                    <Badge id={`entry-status-${entry.id}`} tone="warning">
                      {t(entry.status)}
                    </Badge>
                  )}
                  {reconciled && (
                    <span
                      id={`entry-reconciled-${entry.id}`}
                      title={x("reconciled")}
                      className="inline-flex shrink-0 text-success"
                    >
                      <ShieldCheck aria-hidden="true" className="size-4" />
                      <span className="sr-only">{x("reconciled")}</span>
                    </span>
                  )}
                </div>
                <p
                  id={`entry-meta-${entry.id}`}
                  className="text-[13px] leading-[1.125rem] text-muted-foreground empty:hidden"
                >
                  <span className="sr-only">
                    {t(`kindOne_${entry.kind}`)}.{" "}
                  </span>
                  {/* Below the columns: who it was with, or else where it belongs. */}
                  <span className="@min-[40rem]:hidden">
                    {shortRoute ??
                      (missing || !payee ? (
                        <span
                          className={cn(missing && "font-medium text-warning")}
                        >
                          {classification}
                        </span>
                      ) : (
                        payee
                      ))}
                  </span>
                  <span className="hidden @min-[40rem]:inline">
                    {[payee, ...extra].filter(Boolean).join(", ")}
                  </span>
                </p>
              </div>
              {route ? (
                <p
                  className={cn(
                    "hidden min-w-0 shrink-0 text-sm leading-[1.1875rem] text-muted-foreground",
                    "@min-[40rem]:block",
                    contextAccountId ? "w-42" : "w-80",
                  )}
                >
                  {route}
                </p>
              ) : (
                <>
                  <p
                    className={cn(
                      "hidden w-42 shrink-0 items-center gap-2 text-sm leading-[1.1875rem] text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0",
                      "@min-[40rem]:flex",
                      missing && "font-medium text-warning",
                    )}
                  >
                    <span aria-hidden="true" className="text-foreground">
                      {icon}
                    </span>
                    <span className="min-w-0">{classification}</span>
                  </p>
                  {!contextAccountId && (
                    <p
                      className={cn(
                        "hidden w-35 shrink-0 text-sm leading-[1.1875rem] text-muted-foreground",
                        "@min-[40rem]:block",
                      )}
                    >
                      {account}
                    </p>
                  )}
                </>
              )}
              <div
                id={`entry-value-${entry.id}`}
                className={cn(
                  "min-w-23 shrink-0 text-end text-[15px] leading-5 font-semibold",
                  !hidden &&
                    !row.neutral &&
                    entry.kind === "income" &&
                    "text-success",
                  row.neutral && "font-medium text-muted-foreground",
                )}
              >
                <MoneyValue
                  value={row.value}
                  currency={row.currency}
                  signed={!row.neutral}
                />
                {row.original && (
                  <span className="block text-xs leading-4 font-normal text-muted-foreground">
                    <MoneyValue
                      value={row.original.value}
                      currency={row.original.currency}
                    />
                  </span>
                )}
                {row.withoutRate && (
                  <span className="block text-xs leading-4 font-medium text-warning">
                    {x("noRate")}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </MotionList>
  );
  return (
    <>
      {bare ? list : <Card className="px-4 py-1 sm:px-6">{list}</Card>}
      {left > 0 && (
        <div className="mt-2 flex justify-center">
          <Button ref={setButton} variant="text" onClick={show}>
            {x("showMore", { count: left })}
          </Button>
        </div>
      )}
    </>
  );
}
