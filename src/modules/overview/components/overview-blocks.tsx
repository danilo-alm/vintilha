import { GoalAmount } from "@/modules/planning/components/goal-amount";
import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, ChevronRight } from "lucide-react";
import { ShareBar } from "@/components/financial/share-bar";
import { useDayMonth } from "@/lib/use-day-month";
import {
  BudgetBar,
  BudgetLeft,
  BudgetLeftOf,
  BudgetLeftShort,
  BudgetParts,
} from "@/modules/planning/components/budget-bar";
import { Delta } from "./delta";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { Meter } from "@/components/ui/meter";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Overview } from "../application/overview";
import { CardsIcon } from "@/components/icons";

export type MonthOverview = NonNullable<
  Awaited<ReturnType<Overview["page"]>>["data"]
>;

/** Each block is a summary; this is the way to the area that holds the detail. */
function AreaLink({
  href,
  label,
  children,
}: {
  href: string;
  label?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
    >
      {children}
      <ArrowRight aria-hidden="true" className="size-3" />
    </Link>
  );
}

/** A compact line: what it is on the left, the amount on the right. The row is the link. */
function Row({
  href,
  lead,
  title,
  meta,
  value,
  footer,
}: {
  href?: string;
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  value?: ReactNode;
  footer?: ReactNode;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        {lead}
        <span className="min-w-0 flex-1">
          <span
            className="block truncate text-[13px] leading-5 font-medium transition-colors group-hover/row:text-primary"
            title={typeof title === "string" ? title : undefined}
          >
            {title}
          </span>
          {meta && (
            <span className="flex flex-wrap items-center gap-x-1.5 text-xs leading-4 text-muted-foreground">
              {meta}
            </span>
          )}
        </span>
        {value && (
          <span className="shrink-0 text-end text-[13px] leading-5 font-semibold">
            {value}
          </span>
        )}
        {href && (
          <ChevronRight
            aria-hidden="true"
            className="-ms-1 size-4 shrink-0 text-muted-foreground"
          />
        )}
      </span>
      {footer && <span className="mt-1.5 block">{footer}</span>}
    </>
  );
  const box = "block min-h-11 px-4 py-2";
  return (
    <li>
      {href ? (
        <Link
          href={href}
          className={cn(
            box,
            "group/row transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          )}
        >
          {body}
        </Link>
      ) : (
        <div className={box}>{body}</div>
      )}
    </li>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <ul className="rows">{children}</ul>;
}

/** Stands in for a list with nothing yet: says what appears here and what to do next. */
function Empty({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="px-4 py-4">
      <p className="text-[13px] leading-5 text-muted-foreground">{children}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

const flowFills = { income: "income", expense: "expense" } as const;

/** The month as two bars on one scale and their difference. Each figure leads to its records. */
export function MonthBlock({
  data,
  title,
  monthOf,
  evidenceOf,
  referenceHref,
  className,
}: {
  data: Pick<
    MonthOverview,
    | "totals"
    | "shares"
    | "comparison"
    | "inProgress"
    | "period"
    | "reference"
    | "cardPurchases"
    | "month"
  > & { hasCards: boolean };
  title: string;
  monthOf: (date: string) => string;
  evidenceOf: (metric: "income" | "expense" | "result") => string;
  referenceHref: string;
  className?: string;
}) {
  const t = useTranslations("OverviewExtras");
  const flow = useTranslations("LedgerFlow");
  const format = useFormatter();
  const line = (
    key: "income" | "expense" | "result",
    rising: "good" | "bad",
  ) => {
    const result = key === "result";
    const name = key === "expense" ? "expenseTotal" : key;
    return (
      <div
        key={key}
        className={cn(
          "relative -mx-2 flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring",
          result &&
            "mt-1 pt-3 before:absolute before:inset-x-2 before:top-0 before:h-px before:bg-foreground",
        )}
      >
        <dt className="text-[13px] leading-5 font-medium">
          <Link
            href={evidenceOf(key)}
            aria-label={flow("evidenceOf", { label: flow(name) })}
            className="after:absolute after:inset-0 focus-visible:outline-none"
          >
            {result ? t("monthResult") : flow(name)}
          </Link>
        </dt>
        <dd className="ms-auto flex flex-wrap items-baseline justify-end gap-x-2 text-end">
          <span className="text-xs leading-4 text-muted-foreground">
            <Delta
              change={data.comparison[key]}
              rising={rising}
              partialOf={
                data.inProgress ? monthOf(data.reference.from) : undefined
              }
            />
          </span>
          <MoneyValue
            value={data.totals?.[key] ?? null}
            tone={result ? "auto" : undefined}
            className={cn(
              "font-semibold tracking-[-0.01em]",
              result ? "text-xl leading-7" : "text-base leading-6",
            )}
          />
        </dd>
        {!result && (
          <ShareBar
            className="mt-1"
            size="lg"
            parts={[
              {
                key,
                share: data.shares?.[key] ?? 0,
                fill: flowFills[key],
              },
            ]}
          />
        )}
      </div>
    );
  };
  return (
    <Panel
      className={className}
      title={title}
      description={[
        data.inProgress ? t("referenceProgress") : t("referenceClosed"),
        ...(data.hasCards ? [t("expenseScope")] : []),
      ].join(" ")}
      actions={
        <Link
          href={referenceHref}
          className="inline-flex min-h-11 items-center text-xs text-muted-foreground hover:text-primary hover:underline pointer-fine:min-h-6"
        >
          <span className="sr-only">{t("referenceOpen")}: </span>
          {t("versus", {
            period: data.inProgress
              ? format.dateTimeRange(
                  new Date(`${data.reference.from}T12:00:00Z`),
                  new Date(`${data.reference.to}T12:00:00Z`),
                  { day: "numeric", month: "short", timeZone: "UTC" },
                )
              : monthOf(data.reference.from),
          })}
        </Link>
      }
    >
      <dl>
        {line("income", "good")}
        {line("expense", "bad")}
        {line("result", "good")}
        {/* Outside the result until the statement is paid; budgets already count it. */}
        {data.cardPurchases && (
          <div className="relative -mx-2 flex min-h-11 items-center justify-between gap-x-3 rounded-lg px-2 text-[13px] leading-5 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring pointer-fine:min-h-8">
            <dt className="text-muted-foreground">
              <Link
                href={`/app/cards?month=${data.month}`}
                className="after:absolute after:inset-0 focus-visible:outline-none"
              >
                {t("cardPurchases")}
              </Link>
            </dt>
            <dd className="text-end font-medium">
              + <MoneyValue value={data.cardPurchases} />
            </dd>
          </div>
        )}
      </dl>
    </Panel>
  );
}

export function InvoicesBlock({
  invoices,
  today,
}: {
  invoices: MonthOverview["invoices"];
  today: string;
}) {
  const t = useTranslations("OverviewExtras");
  const cards = useTranslations("Cards");
  const days = useDayMonth();
  const shown = invoices.rows;
  return (
    <Panel
      title={t("invoicesTitle")}
      flush
      actions={
        <AreaLink href="/app/cards" label={t("invoicesOpen")}>
          {invoices.more > 0
            ? t("moreCount", { count: invoices.more })
            : t("open")}
        </AreaLink>
      }
    >
      {shown.length === 0 ? (
        <Empty
          action={
            <AreaLink href="/app/cards">
              {invoices.hasCards ? t("invoicesOpen") : t("invoicesFirst")}
            </AreaLink>
          }
        >
          {invoices.hasCards ? t("invoicesClear") : t("invoicesEmpty")}
        </Empty>
      ) : (
        <Rows>
          {shown.map((row) => {
            const institution = findInstitution(row.institutionId);
            const overdue =
              row.status === "overdue" ||
              (row.status !== "open" && row.due < today);
            const dueToday = !overdue && row.due === today;
            return (
              <Row
                key={`${row.cardId}-${row.cycle}`}
                href={`/app/cards/${row.cardId}`}
                lead={
                  <InstitutionMark
                    size="sm"
                    accent={institution?.accent}
                    secondaryAccent={institution?.secondaryAccent}
                    logo={institution?.logo}
                    icon={CardsIcon}
                  />
                }
                title={row.nickname}
                meta={
                  <>
                    {!dueToday && !overdue && (
                      <>
                        <span className="max-[22.4rem]:hidden">
                          {t("dueOn", { date: days(row.due) })}
                        </span>
                        {/* No room for the words on the narrowest phones: a date is not cut. */}
                        <span className="min-[22.4rem]:hidden">
                          {days(row.due)}
                        </span>
                      </>
                    )}
                    {overdue ? (
                      // The badge already says that it was due: the date alone keeps one line.
                      <>
                        <Badge tone="danger">{cards("status_overdue")}</Badge>
                        <span className="max-[22.4rem]:hidden">
                          {days(row.due)}
                        </span>
                      </>
                    ) : dueToday ? (
                      <Badge tone="warning">{t("dueToday")}</Badge>
                    ) : (
                      row.status !== "open" && (
                        <Badge>
                          {cards(`status_${row.status as "closed"}`)}
                        </Badge>
                      )
                    )}
                  </>
                }
                value={<MoneyValue value={row.amount} />}
              />
            );
          })}
        </Rows>
      )}
    </Panel>
  );
}

export function AgendaBlock({ agenda }: { agenda: MonthOverview["agenda"] }) {
  const t = useTranslations("OverviewExtras");
  const planning = useTranslations("Planning");
  const format = useFormatter();
  // Invoices have their own block beside this one; listing them twice adds nothing.
  const items = agenda.filter((item) => !item.type.startsWith("invoice"));
  const shown = items.slice(0, 5);
  const part = (date: string, unit: "day" | "month") =>
    format.dateTime(
      new Date(`${date}T12:00:00Z`),
      unit === "day"
        ? { day: "numeric", timeZone: "UTC" }
        : { month: "short", timeZone: "UTC" },
    );
  return (
    <Panel
      title={t("agendaTitle")}
      flush
      actions={
        <AreaLink href="/app/planning/agenda" label={t("agendaOpen")}>
          {t("open")}
        </AreaLink>
      }
    >
      {shown.length === 0 ? (
        <Empty
          action={
            <AreaLink href="/app/planning/agenda">{t("agendaOpen")}</AreaLink>
          }
        >
          {t("agendaEmpty")}
        </Empty>
      ) : (
        <Rows>
          {shown.map((item, index) => (
            <Row
              key={`${item.date}-${index}`}
              lead={
                <time
                  dateTime={item.date}
                  className="flex size-9 shrink-0 flex-col items-center justify-center rounded-lg bg-subtle leading-none"
                >
                  <span className="text-sm leading-4 font-semibold tabular-nums">
                    {part(item.date, "day")}
                  </span>
                  <span className="mt-0.5 text-xs leading-3 text-muted-foreground">
                    {part(item.date, "month").replace(".", "")}
                  </span>
                </time>
              }
              title={item.title}
              meta={
                item.type !== "occurrence" && (
                  <span>
                    {planning(`type_${item.type as "goal-deadline"}`)}
                  </span>
                )
              }
              value={
                item.amount === null ||
                item.amount === undefined ? undefined : (
                  <span
                    className={
                      item.kind === "income" ? "text-success" : undefined
                    }
                  >
                    {item.kind === "income"
                      ? "+"
                      : item.kind === "expense"
                        ? "−"
                        : ""}
                    <MoneyValue value={item.amount} />
                  </span>
                )
              }
            />
          ))}
        </Rows>
      )}
    </Panel>
  );
}

export function ReviewBlock({
  review,
  beforeReference,
  className,
}: {
  className?: string;
  review: MonthOverview["review"];
  beforeReference: number;
}) {
  const t = useTranslations("OverviewExtras");
  const balances = useTranslations("Balances");
  const types = (Object.entries(review.byType) as [string, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  return (
    <Panel
      className={className}
      title={t("reviewTitle")}
      actions={
        review.total > 0 && (
          <AreaLink href="/app/review" label={t("reviewOpen")}>
            {t("open")}
          </AreaLink>
        )
      }
    >
      {review.total === 0 ? (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {t("reviewClear")}
        </p>
      ) : (
        <ul className="space-y-1.5 text-[13px] leading-5">
          {types.map(([type, count]) => (
            <li key={type} className="flex justify-between gap-2">
              <span className="min-w-0">
                {t(`review_${type as "uncategorized"}`)}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {count}
              </span>
            </li>
          ))}
        </ul>
      )}
      {beforeReference > 0 && (
        <p className="mt-2 border-t border-divider pt-2 text-xs leading-4 text-warning">
          <Link href="/app/accounts" className="hover:underline">
            {balances("reviewNote", { count: beforeReference })}
          </Link>
        </p>
      )}
    </Panel>
  );
}

export function BudgetBlock({
  budget,
  byCategory,
  month,
}: {
  budget: MonthOverview["budget"];
  byCategory: MonthOverview["categoryBudgets"];
  month: string;
}) {
  const t = useTranslations("OverviewExtras");
  const href = `/app/planning/budgets?month=${month}`;
  return (
    <Panel
      title={t("budgetTitle")}
      actions={
        (budget || byCategory.length > 0) && (
          <AreaLink href={href} label={t("budgetOpen")}>
            {t("open")}
          </AreaLink>
        )
      }
    >
      {byCategory.length > 0 ? (
        <ul className="space-y-2.5">
          {byCategory.map((item) => (
            <li key={item.id}>
              <p className="flex items-baseline justify-between gap-2 text-xs leading-4">
                <span
                  className="min-w-0 truncate font-medium"
                  title={item.name}
                >
                  {item.name}
                </span>
                <BudgetLeftShort result={item} />
              </p>
              <BudgetBar {...item} className="mt-1" size="sm" />
            </li>
          ))}
        </ul>
      ) : budget ? (
        <>
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5">
            <BudgetLeft
              result={budget}
              className="text-xl leading-7 font-semibold tracking-[-0.01em]"
            />{" "}
            <span className="text-muted-foreground">
              <BudgetLeftOf result={budget} />
            </span>
          </p>
          <BudgetBar className="mt-1.5" name={t("budgetOverall")} {...budget} />
          <BudgetParts
            className="mt-1.5"
            state={budget.state}
            result={budget}
          />
        </>
      ) : (
        <>
          <p className="text-xs leading-4 text-muted-foreground">
            {t("budgetEmpty")}
          </p>
          <AreaLink href={href}>{t("budgetFirst")}</AreaLink>
        </>
      )}
    </Panel>
  );
}

export function GoalsBlock({ goals }: { goals: MonthOverview["goals"] }) {
  const t = useTranslations("OverviewExtras");
  return (
    <Panel
      title={t("goalsTitle")}
      actions={
        goals.length > 0 && (
          <AreaLink href="/app/planning/goals" label={t("goalsOpen")}>
            {t("open")}
          </AreaLink>
        )
      }
    >
      {goals.length === 0 ? (
        <>
          <p className="text-[13px] leading-5 text-muted-foreground">
            {t("goalsEmpty")}
          </p>
          <AreaLink href="/app/planning/goals">{t("goalsFirst")}</AreaLink>
        </>
      ) : (
        <ul className="space-y-2.5">
          {goals.map((goal) => (
            <li key={goal.id}>
              {/* A long name takes its own line; the amounts never break. */}
              <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs leading-4">
                <span
                  className="max-w-full truncate font-medium"
                  title={goal.name}
                >
                  {goal.name}
                </span>
                <span className="whitespace-nowrap">
                  <GoalAmount reserved={goal.reserved} target={goal.target} />
                </span>
              </p>
              <Meter
                className="mt-1"
                value={goal.percent ?? 0}
                label={goal.name}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function CategoriesBlock({
  categories,
  hrefOf,
  ratioOf,
  allHref,
  className,
}: {
  className?: string;
  categories: MonthOverview["categories"];
  hrefOf: (categoryId: string | null) => string;
  ratioOf: (amount: string) => number;
  allHref: string;
}) {
  const t = useTranslations("OverviewExtras");
  const flow = useTranslations("LedgerFlow");
  return (
    <Panel
      className={className}
      title={t("categoriesTitle")}
      description={t("categoriesNote")}
      flush
      actions={
        <AreaLink href={allHref} label={t("categoriesOpen")}>
          {t("open")}
        </AreaLink>
      }
    >
      {categories.length === 0 ? (
        <Empty>{t("categoriesEmpty")}</Empty>
      ) : (
        <Rows>
          {categories.map((item) => {
            const name = item.name ?? flow("uncategorized");
            return (
              <Row
                key={item.categoryId ?? "none"}
                href={hrefOf(item.categoryId)}
                title={name}
                meta={
                  item.onCards && (
                    <span>
                      + <MoneyValue value={item.onCards} /> {t("onCards")}
                    </span>
                  )
                }
                value={<MoneyValue value={item.amount} />}
                footer={<Meter value={ratioOf(item.amount)} label={name} />}
              />
            );
          })}
        </Rows>
      )}
    </Panel>
  );
}

export function MerchantsBlock({
  merchants,
  hrefOf,
  allHref,
  className,
}: {
  className?: string;
  merchants: MonthOverview["merchants"];
  hrefOf: (name: string) => string;
  allHref: string;
}) {
  const t = useTranslations("OverviewExtras");
  return (
    <Panel
      className={className}
      title={t("merchantsTitle")}
      description={t("merchantsNote")}
      flush
      actions={
        <AreaLink href={allHref} label={t("merchantsOpen")}>
          {t("open")}
        </AreaLink>
      }
    >
      {merchants.length === 0 ? (
        <Empty>{t("merchantsEmpty")}</Empty>
      ) : (
        <Rows>
          {merchants.map((item) => (
            <Row
              key={item.name}
              href={hrefOf(item.name)}
              title={item.name}
              meta={<span>{t("merchantCount", { count: item.count })}</span>}
              value={<MoneyValue value={item.amount} />}
            />
          ))}
        </Rows>
      )}
    </Panel>
  );
}
