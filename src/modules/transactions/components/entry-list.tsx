import { Card } from "@/components/ui/card";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  SearchX,
  ShieldCheck,
  Split,
  Undo2,
} from "lucide-react";
import {
  BalanceIcon,
  ExpenseIcon,
  IncomeIcon,
  TransactionsIcon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { useGradualList } from "@/lib/use-gradual-list";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { MotionList } from "@/components/ui/motion-list";
import { LabelIcon } from "./label-icon";
import type { AccountView } from "@/modules/accounts/domain/account";
import { findInstitution } from "@/modules/institutions/catalog";
import { useRecordDay } from "@/lib/use-day-month";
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
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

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

export function EntryList({
  result,
  accounts,
  labels,
  contextAccountId,
  returnQuery,
  selectable = false,
  gradualKey,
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
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const recordDay = useRecordDay();
  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const labelById = new Map(labels.map((label) => [label.id, label]));
  // Foreign legs without a rate stay out of the totals, but their rows still show them.
  const legs = [...result.evidence, ...result.pending, ...result.unconverted];
  const detailQuery = returnQuery ?? filtersQuery(result.filters).toString();

  const { shown, left, show, setButton } = useGradualList(
    result.entries,
    gradualKey,
  );

  if (result.entries.length === 0)
    return (
      <EmptyState
        icon={SearchX}
        heading="p"
        title={t("emptyTitle")}
        description={t("empty")}
      />
    );
  const list = (
    <Card className="overflow-hidden">
      <MotionList
        of={detailQuery}
        className="rows [--row-inset:0.75rem] sm:[--row-inset:1rem]"
      >
        {shown.map((entry) => {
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
              <IconTile icon={TransactionsIcon} />
            ) : entry.kind === "income" ? (
              <IconTile icon={IncomeIcon} tone="success" />
            ) : entry.kind === "adjustment" ? (
              <IconTile icon={BalanceIcon} />
            ) : entry.kind === "reimbursement" ? (
              <IconTile icon={Undo2} />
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
              <IconTile icon={ExpenseIcon} />
            );
          const description = (
            <span
              title={entry.description}
              className="block truncate text-[13px] leading-5 font-medium transition-colors group-hover:text-primary"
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
                <span className="min-w-0 truncate">
                  {x("kindWithDirection", {
                    kind: t(`kindOne_${entry.kind}`),
                    direction: x(
                      entry.direction === "out"
                        ? "directionOut"
                        : "directionIn",
                    ),
                  })}
                </span>
              )}
              {divided && (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1",
                    !categorized && "font-medium text-warning",
                  )}
                >
                  <Split aria-hidden="true" className="size-3 shrink-0" />
                  {x("splitInto", { count: entry.splits!.length })}
                </span>
              )}
              {entry.cardPayment && (
                <span className="shrink-0">{t("cardPaymentLabel")}</span>
              )}
              {(entry.kind === "income" || entry.kind === "expense") &&
                !entry.cardPayment &&
                !divided && (
                  <span
                    title={category?.name ?? t("uncategorized")}
                    className={cn(
                      "max-w-full shrink-0 truncate sm:max-w-[calc(100%-2rem)]",
                      !category && "font-medium text-warning",
                    )}
                  >
                    {category?.name ?? t("uncategorized")}
                  </span>
                )}
              {entry.origin?.method && (
                <span className="hidden shrink-0 sm:inline">
                  {x(`method_${entry.origin.method}`)}
                </span>
              )}
              {entry.payee && entry.payee !== entry.description && (
                <span
                  className="hidden min-w-0 truncate sm:inline sm:max-w-56"
                  title={entry.payee}
                >
                  <span className="sr-only">{t("payee")}: </span>
                  {entry.payee}
                </span>
              )}
              {tags && (
                <span
                  className="hidden min-w-0 truncate sm:inline sm:max-w-56"
                  title={tags}
                >
                  <span className="sr-only">{t("tags")}: </span>
                  {tags}
                </span>
              )}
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
              <span
                key={id}
                className="flex min-w-5 items-center gap-1 overflow-hidden max-sm:max-w-full max-sm:shrink-0"
              >
                {Arrow && (
                  <Arrow
                    aria-hidden="true"
                    className="me-0.5 size-3 shrink-0"
                  />
                )}
                {entry.kind === "transfer" && (
                  <span className="sr-only">{t(label)}: </span>
                )}
                <InstitutionMark
                  size="xs"
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  icon={accountIcon(account)}
                />
                <span className="min-w-0 truncate" title={account.nickname}>
                  {account.nickname}
                </span>
              </span>
            );
          };
          const describedBy = `entry-meta-${entry.id} entry-value-${entry.id} entry-when-${entry.id}${entry.status === "pending" ? ` entry-status-${entry.id}` : ""}${reconciled ? ` entry-reconciled-${entry.id}` : ""}`;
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
              className="group relative flex min-w-0 items-start gap-x-2 px-3 py-2.5 transition-colors hover:bg-subtle/60 has-[input:checked]:bg-primary-soft/40 sm:gap-x-3 sm:px-4"
            >
              <div className="w-8 shrink-0">
                {selectable ? (
                  <SelectableLeading id={entry.id} label={entry.description}>
                    {icon}
                  </SelectableLeading>
                ) : (
                  icon
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-start gap-x-3">
                  <div className="flex min-w-0 flex-1 items-center gap-x-2">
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
                  <p
                    id={`entry-value-${entry.id}`}
                    className={cn(
                      "shrink-0 text-end text-[13px] leading-5 font-semibold",
                      entry.kind === "income" && "text-success",
                      entry.kind === "transfer" && "text-muted-foreground",
                    )}
                  >
                    <MoneyValue value={amount} currency={currency} />
                  </p>
                </div>
                <div className="flex min-w-0 items-start gap-x-3 text-xs leading-5 text-muted-foreground">
                  {/* On a phone the account and the category are whole: what does not fit beside the
                      date takes one more line, instead of cutting the names. */}
                  <div
                    id={`entry-meta-${entry.id}`}
                    className="flex min-w-0 flex-1 items-center gap-x-2.5 max-sm:flex-wrap"
                  >
                    <span className="sr-only">
                      {t(`kindOne_${entry.kind}`)}
                    </span>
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
                  <p
                    id={`entry-when-${entry.id}`}
                    className="shrink-0 text-end whitespace-nowrap"
                  >
                    {converted && (
                      <>
                        ≈ <MoneyValue value={converted} />
                        {" · "}
                      </>
                    )}
                    {foreign && !converted && visibleLeg && (
                      <span className="font-medium text-warning">
                        {x("noRate")}
                        {" · "}
                      </span>
                    )}
                    <time dateTime={date}>{recordDay(date)}</time>
                  </p>
                </div>
              </div>
              <ChevronRight
                aria-hidden="true"
                className="-ms-1 size-4 shrink-0 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5 max-sm:hidden motion-reduce:transform-none motion-reduce:transition-none"
              />
            </li>
          );
        })}
      </MotionList>
    </Card>
  );
  return left > 0 ? (
    <>
      {list}
      <div className="mt-2 flex justify-center">
        <Button ref={setButton} variant="ghost" onClick={show}>
          {x("showMore", { count: left })}
        </Button>
      </div>
    </>
  ) : (
    list
  );
}
