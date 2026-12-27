"use client";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { ReviewIcon } from "@/components/icons";
import { ColumnsChart } from "@/components/financial/columns-chart";
import { GoalTrail } from "@/components/financial/goal-trail";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { ShareBar, ShareMark } from "@/components/financial/share-bar";
import { Sparkline } from "@/components/financial/sparkline";
import { StateDot } from "@/components/financial/state-dot";
import { Timeline } from "@/components/financial/timeline";
import { TrailChart } from "@/components/financial/trail-chart";
import { Badge } from "@/components/ui/badge";
import { everydayName } from "@/components/financial/institution-choices";
import { Masked } from "@/components/ui/meter";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { formatMoney } from "@/lib/format-money";
import { useRecordDay } from "@/lib/use-day-month";
import { usePhone } from "@/lib/use-phone";
import { cn } from "@/lib/utils";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  BudgetBar,
  BudgetLeft,
  BudgetLeftOf,
  BudgetLeftText,
  BudgetParts,
} from "@/modules/planning/components/budget-bar";
import { GoalAmount } from "@/modules/planning/components/goal-amount";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import type { HomeView } from "../read-models/home";
import type { Overview } from "../application/overview";

type MonthData = NonNullable<Awaited<ReturnType<Overview["page"]>>["data"]>;

/** A title and the way to the area that holds the rest. */
export function BlockTitle({
  title,
  note,
  href,
  action,
  label,
  tight = false,
  stack = false,
  children,
}: {
  title: string;
  note?: ReactNode;
  href?: string;
  /** Visible words of the link. */
  action?: string;
  /** What the link says to a screen reader. */
  label?: string;
  /** One line of text high on a phone; the link still answers to a whole finger. */
  tight?: boolean;
  /** What is beside the title is wide: on the narrowest phones it goes under it. */
  stack?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-7 items-center justify-between gap-3",
        tight && "max-sm:min-h-6",
        stack && "max-[22.4rem]:flex-wrap",
      )}
    >
      <div className="min-w-0">
        <h2 className="text-[17px] leading-[1.35rem] font-semibold">{title}</h2>
        {note && (
          <p className="mt-0.5 text-[13px] leading-[1.125rem] text-muted-foreground">
            {note}
          </p>
        )}
      </div>
      {href && (
        <Link
          href={href}
          aria-label={label}
          className={cn(
            "inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline pointer-fine:min-h-7",
            tight && tightAction,
          )}
        >
          {action}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      )}
      {children}
    </div>
  );
}

const tightAction =
  "max-sm:relative max-sm:min-h-6 max-sm:after:absolute max-sm:after:-inset-x-3 max-sm:after:-inset-y-2.5";

/** Opens the rest of a block where it is. */
function Fold({
  open,
  onToggle,
  controls,
  name,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  controls: string;
  /** The block, for who does not see which one the button is in. */
  name: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-sm text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        tightAction,
      )}
    >
      <span>
        {children}
        <span className="sr-only">: {name}</span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className={cn("size-3.5 transition-transform", open && "rotate-90")}
      />
    </button>
  );
}

/** What asks for a look, in one line; it only exists when there is something. */
export function ReviewStrip({ review }: { review: HomeView["review"] }) {
  const t = useTranslations("Home");
  if (!review.total) return null;
  const bank = findInstitution(review.difference?.institutionId ?? null);
  return (
    <Link
      href="/app/review"
      className="flex items-center gap-3 rounded-xl bg-warning-soft px-4 py-3 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5"
    >
      <ReviewIcon
        aria-hidden="true"
        className="size-6 shrink-0 text-warning max-sm:hidden"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-5 font-semibold">
          {t("reviewCount", { count: review.total })}
        </span>
        {/* On a phone only what is specific takes a second line. */}
        <span
          className={cn(
            "block text-sm leading-5",
            !review.difference && "max-sm:hidden",
          )}
        >
          {review.difference
            ? t.rich(
                review.difference.below ? "balanceBelow" : "balanceAbove",
                {
                  name: bank ? everydayName(bank) : review.difference.name,
                  gender: bank ? (bank.feminine ? "f" : "m") : "other",
                  amount: () => (
                    <MoneyValue value={review.difference!.amount} />
                  ),
                },
              )
            : t("reviewNote")}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-[18px] shrink-0 text-warning"
      />
    </Link>
  );
}

/** Rows of the next dates before the rest is asked for, on a phone. */
const firstNext = 3;

/** Invoices and agenda in one line of dates. A phone starts with the first ones, a line each. */
export function NextBlock({
  items,
  today,
}: {
  items: HomeView["next"];
  today: string;
}) {
  const t = useTranslations("Home");
  const extras = useTranslations("OverviewExtras");
  const cards = useTranslations("Cards");
  const invoice = useInvoiceTitle();
  const format = useFormatter();
  const weekday = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      weekday: "long",
      timeZone: "UTC",
    });
  const phone = usePhone();
  const listId = useId();
  const [all, setAll] = useState(false);
  const rows = items.map((item, index) => {
    const isInvoice = item.type === "invoice-due";
    const bank = findInstitution(item.institutionId);
    const late = item.status === "overdue";
    const badge = late ? (
      <Badge tone="danger" className="me-1.5">
        {cards("status_overdue")}
      </Badge>
    ) : (
      item.date === today && (
        <Badge tone="warning" className="me-1.5">
          {extras("dueToday")}
        </Badge>
      )
    );
    return {
      key: `${item.type}-${item.refId}-${item.date}-${index}`,
      date: item.date,
      state: late ? ("late" as const) : ("plan" as const),
      href: isInvoice
        ? `/app/cards/${item.refId}`
        : item.type === "goal-deadline"
          ? "/app/planning/goals"
          : "/app/planning/agenda",
      lead: isInvoice && bank && (
        <InstitutionMark
          size="xs"
          accent={bank.accent}
          secondaryAccent={bank.secondaryAccent}
          logo={bank.logo}
        />
      ),
      title: isInvoice ? invoice(item.institutionId) : item.name,
      // One line has no room for both: the name of the card tells two invoices apart.
      short: isInvoice ? item.name : null,
      badge,
      note: (
        <>
          {badge}
          {isInvoice
            ? item.status === "open"
              ? t("stillOpen", { name: item.name })
              : item.name
            : item.type === "goal-deadline"
              ? t("goalDeadline")
              : item.date !== item.planned
                ? t("movedFrom", {
                    day: Number(item.planned.slice(8)),
                    weekday: weekday(item.planned),
                  })
                : (item.account ?? undefined)}
        </>
      ),
      value: item.amount !== null && item.type !== "goal-deadline" && (
        <span className={item.kind === "income" ? "text-success" : undefined}>
          {item.kind === "income"
            ? "+"
            : item.kind === "expense"
              ? "\u2212"
              : ""}
          <MoneyValue value={item.amount} />
        </span>
      ),
    };
  });
  const rest = phone ? Math.max(0, rows.length - firstNext) : 0;
  const part = (date: string, options: Record<string, string>) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  const agenda = {
    href: "/app/planning/agenda",
    action: t("agenda"),
    label: extras("agendaOpen"),
  };
  return (
    <section>
      <BlockTitle
        title={t("nextTitle")}
        tight={phone}
        {...(rest ? {} : agenda)}
      >
        {rest > 0 && (
          <Fold
            open={all}
            onToggle={() => setAll((now) => !now)}
            controls={listId}
            name={t("nextTitle")}
          >
            {all ? t("seeLess") : t("seeMore", { count: rest })}
          </Fold>
        )}
      </BlockTitle>
      {items.length === 0 ? (
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          {t("nextEmpty")}
        </p>
      ) : phone && !all ? (
        <ol id={listId} className="mt-1.5 -mb-1">
          {rows.slice(0, firstNext).map((row) => (
            <li key={row.key}>
              <Link
                href={row.href}
                className="-mx-2 flex min-h-10 flex-wrap items-center gap-x-3 rounded-lg px-2 py-1 text-[15px] leading-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <time
                  dateTime={row.date}
                  className="w-12 shrink-0 text-sm whitespace-nowrap text-muted-foreground"
                >
                  <span className="font-semibold text-foreground tabular-nums">
                    {part(row.date, { day: "numeric" })}
                  </span>{" "}
                  {part(row.date, { month: "short" }).replace(".", "")}
                </time>
                <StateDot state={row.state} size={8} />
                <span className="min-w-0 flex-1 font-medium">
                  <span className="line-clamp-2 break-words">
                    {row.short ?? row.title}
                  </span>
                  {row.badge}
                </span>
                {row.value && (
                  <span className="shrink-0 font-semibold max-[22.4rem]:basis-full max-[22.4rem]:ps-20">
                    {row.value}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div id={listId}>
          <Timeline className="mt-1" items={rows} />
          {rest > 0 && (
            <Link
              href={agenda.href}
              className="-mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              {t("seeAgenda")}
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

/** The limit of the month and the categories past or near their own. */
export function BudgetBlock({
  budget,
  limits,
  byCategory,
  month,
}: {
  budget: MonthData["budget"];
  limits: HomeView["limits"];
  byCategory: MonthData["categoryBudgets"];
  month: string;
}) {
  const t = useTranslations("OverviewExtras");
  const home = useTranslations("Home");
  const href = `/app/planning/budgets?month=${month}`;
  const some = budget || byCategory.length > 0;
  return (
    <section>
      <BlockTitle
        title={home("budgetTitle")}
        tight
        {...(some ? { href, action: t("open"), label: t("budgetOpen") } : {})}
      />
      {budget ? (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-[15px] leading-6 text-muted-foreground max-sm:gap-x-1 max-sm:text-sm max-sm:leading-6">
            <BudgetLeft
              result={budget}
              className="text-xl leading-6 font-semibold tracking-[-0.01em] text-foreground sm:text-[25px] sm:leading-8"
            />
            <span>
              <BudgetLeftOf result={budget} />
            </span>
          </p>
          <BudgetBar
            className="mt-2.5 max-sm:[&_[data-share-bar]]:h-2"
            size="lg"
            name={t("budgetOverall")}
            {...budget}
          />
          <BudgetParts className="mt-2.5 sm:mt-3" result={budget} />
          {limits.length > 0 && (
            <ul className="mt-1.5 max-sm:-mb-1.5 sm:mt-3 sm:border-t sm:border-divider sm:pt-2">
              {limits.map((item) => (
                <li
                  key={item.id}
                  className="flex min-h-9 items-center gap-2 text-[15px] leading-5 max-sm:text-sm"
                >
                  <Badge tone={item.state === "over" ? "danger" : "warning"}>
                    {home(item.state === "over" ? "over" : "near")}
                  </Badge>
                  <span className="min-w-0 flex-1 truncate" title={item.name}>
                    {item.name}
                  </span>
                  <BudgetLeftText result={item} />
                </li>
              ))}
            </ul>
          )}
        </>
      ) : byCategory.length > 0 ? (
        <ul className="mt-2 space-y-3.5">
          {byCategory.map((item) => (
            <li key={item.id}>
              <p className="flex items-baseline justify-between gap-2 text-[15px] leading-5">
                <span className="min-w-0 truncate" title={item.name}>
                  {item.name}
                </span>
                <BudgetLeftText result={item} />
              </p>
              <BudgetBar {...item} className="mt-1.5" size="sm" />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
            {t("budgetEmpty")}
          </p>
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
          >
            {t("budgetFirst")}
          </Link>
        </>
      )}
    </section>
  );
}

const zero = /^-?0+(\.0+)?$/;
const quiet =
  "underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** The difference to the period of comparison, in words; private mode does not say which way. */
function Compared({
  amount,
  versus,
  href,
}: {
  amount: string;
  versus: string;
  href: string;
}) {
  const t = useTranslations("Home");
  const { hidden } = useFinancialPrivacy();
  return (
    <p className="mt-1.5 text-[13px] leading-[1.125rem] text-muted-foreground">
      <Link href={href} className={quiet}>
        {zero.test(amount) && !hidden
          ? t("sameAs", { period: versus })
          : t.rich(
              hidden
                ? "differsFrom"
                : amount.startsWith("-")
                  ? "lessThan"
                  : "moreThan",
              {
                period: versus,
                amount: () => <MoneyValue value={amount.replace("-", "")} />,
              },
            )}
      </Link>
    </p>
  );
}

/** What came in, what was spent and what is left of it, with the cards on the day of purchase. */
export function MonthBlock({
  month,
  title,
  versus,
  comparison,
  referenceHref,
  evidenceOf,
  cardsHref,
}: {
  month: HomeView["month"];
  title: string;
  /** The period that income is compared with, in words. */
  versus: string;
  comparison: { amount: string } | null;
  referenceHref: string;
  evidenceOf: (metric: "income" | "expense" | "result") => string;
  cardsHref: string;
}) {
  const t = useTranslations("Home");
  const flow = useTranslations("LedgerFlow");
  const onCards = !zero.test(month.cards);
  const phone = usePhone();
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const brief = phone && !open;
  return (
    <section>
      <BlockTitle
        title={title}
        note={brief ? undefined : t("purchaseDay")}
        tight
      >
        {phone && (
          <Fold
            open={open}
            onToggle={() => setOpen((now) => !now)}
            controls={bodyId}
            name={title}
          >
            {t(open ? "closeBlock" : "openBlock")}
          </Fold>
        )}
      </BlockTitle>
      {brief && (
        <dl id={bodyId} className="mt-2.5 space-y-2.5 text-[15px] leading-5">
          {(
            [
              ["cameIn", month.income, month.shares.income, "income"],
              ["spent", month.spent, month.shares.spent, "expense"],
            ] as const
          ).map(([key, value, share, fill]) => (
            <div key={key} className="flex flex-wrap justify-between gap-x-3">
              <dt>{t(key)}</dt>
              <dd className="font-semibold">
                <MoneyValue value={value} />
              </dd>
              <dd className="mt-1.5 basis-full">
                <ShareBar size="sm" parts={[{ key, share, fill }]} />
              </dd>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-x-3 border-t border-divider pt-2.5 font-semibold">
            <dt>{t("leftOver")}</dt>
            <dd>
              <MoneyValue value={month.left} tone="auto" />
            </dd>
          </div>
        </dl>
      )}
      <div
        id={brief ? undefined : bodyId}
        hidden={brief}
        className="mt-3.5 space-y-3.5"
      >
        <div>
          <dl className="flex items-baseline justify-between gap-3">
            <dt className="text-[15px] leading-5">
              <Link
                href={evidenceOf("income")}
                aria-label={flow("evidenceOf", { label: flow("income") })}
                className={quiet}
              >
                {t("cameIn")}
              </Link>
            </dt>
            <dd className="text-[19px] leading-6 font-semibold">
              <MoneyValue value={month.income} />
            </dd>
          </dl>
          <ShareBar
            className="mt-1.5 h-3"
            parts={[
              { key: "income", share: month.shares.income, fill: "income" },
            ]}
          />
          {comparison && (
            <Compared
              amount={comparison.amount}
              versus={versus}
              href={referenceHref}
            />
          )}
        </div>
        <div>
          <dl className="flex items-baseline justify-between gap-3">
            <dt className="text-[15px] leading-5">{t("spent")}</dt>
            <dd className="text-[19px] leading-6 font-semibold">
              <MoneyValue value={month.spent} />
            </dd>
          </dl>
          <ShareBar
            className="mt-1.5 h-3"
            parts={[
              {
                key: "accounts",
                share: month.shares.accounts,
                fill: "expense",
              },
              {
                key: "cards",
                share: month.shares.cards,
                fill: "expense",
                planned: true,
              },
            ]}
          />
          <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[1.125rem] text-muted-foreground">
            <Link
              href={evidenceOf("expense")}
              aria-label={flow("evidenceOf", { label: flow("expenseTotal") })}
              className={quiet}
            >
              {t.rich("inAccounts", {
                amount: () => <MoneyValue value={month.accounts} />,
              })}
            </Link>
            {onCards && (
              <Link href={cardsHref} className={quiet}>
                {t.rich("onCards", {
                  amount: () => <MoneyValue value={month.cards} />,
                })}
              </Link>
            )}
          </p>
          {month.spentChange && (
            <Compared
              amount={month.spentChange.amount}
              versus={versus}
              href={referenceHref}
            />
          )}
        </div>
        <dl className="border-t-2 border-foreground pt-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[15px] leading-5 font-semibold">
              {t("leftOver")}
            </dt>
            <dd className="text-[21px] leading-7 font-semibold">
              <MoneyValue value={month.left} tone="auto" />
            </dd>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-3 text-[13px] leading-[1.125rem] text-muted-foreground">
            <dt>{t("accountsOnly")}</dt>
            <dd>
              <Link
                href={evidenceOf("result")}
                aria-label={flow("evidenceOf", { label: flow("result") })}
                className="relative underline underline-offset-4 after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <MoneyValue value={month.result} />
              </Link>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/** Where the money went, by category or by who received it, on one scale. */
export function SpentBlock({
  categories,
  payees,
  categoryHref,
}: {
  categories: HomeView["categories"];
  payees: HomeView["payees"];
  categoryHref: (categoryId: string | null) => string;
}) {
  const t = useTranslations("Home");
  const flow = useTranslations("LedgerFlow");
  const extras = useTranslations("OverviewExtras");
  const [by, setBy] = useState<"category" | "payee">("category");
  const rows =
    by === "category"
      ? categories.map((item) => ({
          ...item,
          key: item.key ?? "none",
          title: item.name ?? flow("uncategorized"),
          href: categoryHref(item.key),
          icon: item.key
            ? ((item.icon ?? "other") as LabelIconKey)
            : ("uncategorized" as const),
        }))
      : payees.map((item) => ({
          ...item,
          key: item.key ?? "",
          title: item.name,
          href: `/app/transactions/payees/view?${new URLSearchParams({ name: item.name })}`,
          icon: null,
        }));
  const cards = rows.some((row) => row.shares.cards > 0);
  return (
    <section>
      <BlockTitle title={t("spentTitle")} stack>
        <SegmentedControl
          name="spent-by"
          aria-label={t("spentBy")}
          value={by}
          onValueChange={setBy}
          options={[
            { value: "category", label: t("byCategory") },
            { value: "payee", label: t("byPayee") },
          ]}
        />
      </BlockTitle>
      {rows.length === 0 ? (
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          {extras(by === "category" ? "categoriesEmpty" : "merchantsEmpty")}
        </p>
      ) : (
        <>
          <ul className="mt-2 space-y-0.5">
            {rows.map((row) => (
              <li key={row.key}>
                <Link
                  href={row.href}
                  className="-mx-2 block rounded-lg px-2 py-1.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex items-center gap-2.5 text-[15px] leading-5">
                    {row.icon && (
                      <LabelIcon
                        icon={row.icon}
                        className="size-[18px] text-muted-foreground"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">{row.title}</span>
                    <MoneyValue value={row.amount} className="font-semibold" />
                  </span>
                  <ShareBar
                    size="sm"
                    className="mt-1.5"
                    parts={[
                      {
                        key: "accounts",
                        share: row.shares.accounts,
                        fill: "trail",
                      },
                      {
                        key: "cards",
                        share: row.shares.cards,
                        fill: "trail",
                        planned: true,
                      },
                    ]}
                  />
                </Link>
              </li>
            ))}
          </ul>
          {cards && (
            <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[1.125rem] text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <ShareMark fill="trail" />
                {t("legendAccounts")}
              </li>
              <li className="flex items-center gap-1.5">
                <ShareMark fill="trail" planned />
                {t("legendCards")}
              </li>
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export function GoalsBlock({ goals }: { goals: MonthData["goals"] }) {
  const t = useTranslations("OverviewExtras");
  const some = goals.length > 0;
  return (
    <section>
      <BlockTitle
        title={t("goalsTitle")}
        href="/app/planning/goals"
        action={some ? t("open") : t("goalsFirst")}
        label={some ? t("goalsOpen") : undefined}
      />
      {!some ? (
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          {t("goalsEmpty")}
        </p>
      ) : (
        <ul className="mt-3 space-y-4">
          {goals.map((goal) => (
            <li key={goal.id}>
              <p className="flex items-baseline gap-2.5 text-[15px] leading-5">
                <span className="min-w-0 flex-1 truncate" title={goal.name}>
                  {goal.name}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums">
                  <Masked>{Math.floor(goal.percent ?? 0)}%</Masked>
                </span>
              </p>
              <div className="mt-1.5">
                <GoalTrail percent={goal.percent ?? 0} label={goal.name} />
              </div>
              <p className="mt-1 text-[13px] leading-[1.125rem] text-muted-foreground">
                <GoalAmount reserved={goal.reserved} target={goal.target} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function WorthBlock({
  position,
  series,
  known,
}: {
  position: MonthData["position"];
  series: MonthData["netWorth"];
  known: boolean;
}) {
  const t = useTranslations("OverviewExtras");
  const format = useFormatter();
  const detail = useReadingDetail();
  const recordDay = useRecordDay();
  const locale = useLocale();
  const money = (value: string) => formatMoney(value, locale, "BRL");
  const month = (date: string) =>
    format
      .dateTime(new Date(`${date}T12:00:00Z`), {
        month: "short",
        timeZone: "UTC",
      })
      .replace(".", "");
  const last = series.length - 1;
  const zero = (value: string) => /^-?0+(\.0+)?$/.test(value);
  const total = position?.total ?? null;
  return (
    <section>
      <BlockTitle
        title={t("netWorth")}
        href="/app/investments/net-worth"
        action={t("open")}
        label={t("netWorthOpen")}
      />
      <p className="mt-2 text-[25px] leading-8 font-semibold tracking-[-0.01em]">
        <MoneyValue
          value={total !== null && (known || !zero(total)) ? total : null}
          tone="auto"
        />
      </p>
      {position?.limited && (
        <p className="mt-1 text-[13px] leading-[1.125rem] text-muted-foreground">
          {t("positionLimited")}
        </p>
      )}
      {known && last > 0 && (
        <TrailChart
          className="mt-2"
          smooth
          height={180}
          label={t("netWorthTitle")}
          points={series.map((point, index) => ({
            x: index / last,
            value: point.total,
            detail: detail(
              recordDay(point.date),
              t("netWorth"),
              money(point.total),
            ),
            mark: index === last ? "today" : point.limited ? "plan" : "done",
            ...(index === last || index === 0
              ? { label: money(point.total) }
              : {}),
          }))}
          axis={series.map((point, index) => ({
            x: index / last,
            text: month(point.date),
          }))}
        />
      )}
    </section>
  );
}

export function HistoryBlock({
  points,
}: {
  points: readonly {
    month: string;
    href: string;
    income: string;
    expense: string;
  }[];
}) {
  const t = useTranslations("Home");
  const format = useFormatter();
  const locale = useLocale();
  const name = (month: string, style: "long" | "short") =>
    format
      .dateTime(new Date(`${month}-15T12:00:00Z`), {
        month: style,
        ...(style === "long" ? { year: "numeric" } : {}),
        timeZone: "UTC",
      })
      .replace(".", "");
  const phone = usePhone();
  const chartId = useId();
  const [open, setOpen] = useState(false);
  const brief = phone && !open;
  const legend = (
    <ul className="mt-2 flex gap-4 text-[13px] leading-[1.125rem] text-muted-foreground">
      <li className="flex items-center gap-1.5">
        <ShareMark fill="income" />
        {t("cameIn")}
      </li>
      <li className="flex items-center gap-1.5">
        <ShareMark fill="expense" />
        {t("wentOut")}
      </li>
    </ul>
  );
  return (
    <section>
      <BlockTitle title={t("historyTitle")} tight>
        {phone && (
          <Fold
            open={open}
            onToggle={() => setOpen((now) => !now)}
            controls={chartId}
            name={t("historyTitle")}
          >
            {t(open ? "closeBlock" : "openBlock")}
          </Fold>
        )}
      </BlockTitle>
      {!brief && legend}
      <div id={chartId}>
        <ColumnsChart
          className={brief ? "mt-1" : "mt-3"}
          height={brief ? 88 : 220}
          scale={!brief}
          barWidth={brief ? 10 : 14}
          fills={["income", "expense"]}
          label={t("historyLabel")}
          columns={points.map((point, index) => ({
            key: point.month,
            label: name(point.month, "short"),
            values: [point.income, point.expense],
            href: point.href,
            current: index === points.length - 1,
            name: t("historyPoint", {
              month: name(point.month, "long"),
              income: formatMoney(point.income, locale, "BRL"),
              expense: formatMoney(point.expense, locale, "BRL"),
            }),
          }))}
        />
      </div>
      {brief && legend}
    </section>
  );
}

/** A phone keeps one value of an area beside another; the whole card opens the area. */
function HalfCard({
  title,
  href,
  children,
}: {
  title: string;
  href: string;
  children: ReactNode;
}) {
  return (
    // A long amount takes the width it needs, and the other card goes to the next line.
    <Link
      href={href}
      className="flex flex-[1_1_140px] flex-col gap-1.5 rounded-xl border border-outline bg-card p-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] leading-5 font-semibold">{title}</h2>
        <ChevronRight aria-hidden="true" className="size-4 text-primary" />
      </span>
      {children}
    </Link>
  );
}

const halfValue = "text-[17px] leading-6 font-semibold whitespace-nowrap";
const halfNote = "text-sm leading-5 text-muted-foreground";

export function GoalsAndWorth({
  goals,
  position,
  series,
  known,
}: {
  goals: HomeView["goals"];
  position: MonthData["position"];
  series: MonthData["netWorth"];
  known: boolean;
}) {
  const t = useTranslations("Home");
  const extras = useTranslations("OverviewExtras");
  const total = position?.total ?? null;
  return (
    <div className="flex flex-wrap gap-3">
      <HalfCard title={extras("goalsTitle")} href="/app/planning/goals">
        <span className={halfValue}>
          <MoneyValue value={goals.reserved} />
        </span>
        <span className={halfNote}>
          {goals.count
            ? t("inGoals", { count: goals.count })
            : extras("goalsFirst")}
        </span>
      </HalfCard>
      <HalfCard title={extras("netWorth")} href="/app/investments/net-worth">
        <span className={halfValue}>
          <MoneyValue
            value={
              total !== null && (known || !zero.test(total)) ? total : null
            }
            tone="auto"
          />
        </span>
        {known && series.length > 1 && (
          <Sparkline values={series.map((point) => point.total)} />
        )}
        {position?.limited && (
          <span className="w-0 min-w-full text-[13px] leading-[1.125rem] text-muted-foreground">
            {extras("positionLimited")}
          </span>
        )}
      </HalfCard>
    </div>
  );
}
