import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Goal,
  Inbox,
  PieChart,
  Sparkles,
  Store,
  Wallet,
} from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { Masked, Meter } from "@/components/ui/meter";
import { Panel } from "@/components/ui/panel";
import { ServiceUnavailableNotice } from "@/components/ui/service-unavailable";
import { cn } from "@/lib/utils";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Overview } from "../application/overview";

export type MonthOverview = Awaited<ReturnType<Overview["month"]>>;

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
          <span className="block text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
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
            "transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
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
  return <ul className="divide-y divide-divider">{children}</ul>;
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

function useDays() {
  const format = useFormatter();
  return (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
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
  const days = useDays();
  const rows = invoices
    .flatMap((card) => [
      ...card.pending.map((invoice) => ({
        card,
        key: `${card.cardId}-${invoice.cycle}`,
        amount: invoice.outstanding,
        due: invoice.due,
        status: invoice.status as string,
      })),
      ...(card.open
        ? [
            {
              card,
              key: `${card.cardId}-open`,
              amount: card.open.total,
              due: card.open.due,
              status: "open",
            },
          ]
        : []),
    ])
    .sort((a, b) => a.due.localeCompare(b.due));
  const shown = rows.slice(0, 5);
  return (
    <Panel
      title={t("invoicesTitle")}
      description={t("invoicesNote")}
      icon={CreditCard}
      tone="rose"
      flush
      actions={
        <AreaLink href="/app/cards" label={t("invoicesOpen")}>
          {rows.length > shown.length
            ? t("moreCount", { count: rows.length - shown.length })
            : t("open")}
        </AreaLink>
      }
    >
      {shown.length === 0 ? (
        <Empty
          action={
            <AreaLink href="/app/cards">
              {invoices.length ? t("invoicesOpen") : t("invoicesFirst")}
            </AreaLink>
          }
        >
          {invoices.length ? t("invoicesClear") : t("invoicesEmpty")}
        </Empty>
      ) : (
        <Rows>
          {shown.map((row) => {
            const institution = findInstitution(row.card.institutionId);
            const overdue =
              row.status === "overdue" ||
              (row.status !== "open" && row.due < today);
            return (
              <Row
                key={row.key}
                href={`/app/cards/${row.card.cardId}`}
                lead={
                  <InstitutionMark
                    size="sm"
                    accent={institution?.accent}
                    secondaryAccent={institution?.secondaryAccent}
                    logo={institution?.logo}
                  />
                }
                title={row.card.nickname}
                meta={
                  <>
                    {overdue ? (
                      <Badge tone="danger">{cards("status_overdue")}</Badge>
                    ) : (
                      <span>{cards(`status_${row.status as "open"}`)}</span>
                    )}
                    <span>
                      {!overdue && "· "}
                      {t("dueOn", { date: days(row.due) })}
                    </span>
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
      description={t("agendaNote")}
      icon={CalendarDays}
      tone="amber"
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
                  className="flex size-8 shrink-0 flex-col items-center justify-center rounded-lg bg-subtle leading-none"
                >
                  <span className="text-[13px] font-semibold tabular-nums">
                    {part(item.date, "day")}
                  </span>
                  <span className="mt-0.5 text-[9px] text-muted-foreground uppercase">
                    {part(item.date, "month").replace(".", "")}
                  </span>
                </time>
              }
              title={item.title}
              meta={
                <span>{planning(`type_${item.type as "occurrence"}`)}</span>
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
}: {
  review: MonthOverview["review"];
  beforeReference: number;
}) {
  const t = useTranslations("OverviewExtras");
  const balances = useTranslations("Balances");
  const areas = useTranslations("Areas");
  const types = (Object.entries(review.byType) as [string, number][])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const shown = types.slice(0, 3);
  return (
    <Panel
      title={t("reviewTitle")}
      icon={review.total ? Inbox : CheckCircle2}
      tone={review.total ? "warning" : "success"}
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
        <>
          <p className="text-xl leading-7 font-semibold tracking-tight tabular-nums">
            <span aria-hidden="true">{review.total}</span>
            <span className="sr-only">
              {areas("reviewCount", { count: review.total })}
            </span>
          </p>
          <ul className="mt-1 space-y-0.5 text-xs leading-4 text-muted-foreground">
            {shown.map(([type, count]) => (
              <li key={type} className="flex justify-between gap-2">
                <span className="min-w-0">
                  {t(`review_${type as "uncategorized"}`)}
                </span>
                <span className="shrink-0 font-medium text-foreground tabular-nums">
                  {count}
                </span>
              </li>
            ))}
            {types.length > shown.length && (
              <li>
                {t("reviewOthers", { count: types.length - shown.length })}
              </li>
            )}
          </ul>
        </>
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
  month,
}: {
  budget: MonthOverview["budget"];
  month: string;
}) {
  const t = useTranslations("OverviewExtras");
  const planning = useTranslations("Planning");
  const href = `/app/planning/budgets?month=${month}`;
  const tone =
    budget?.state === "over"
      ? "danger"
      : budget?.state === "alert"
        ? "warning"
        : "primary";
  return (
    <Panel
      title={t("budgetTitle")}
      icon={Wallet}
      tone="primary"
      actions={
        budget && (
          <AreaLink href={href} label={t("budgetOpen")}>
            {t("open")}
          </AreaLink>
        )
      }
    >
      <p className="text-xl leading-7 font-semibold tracking-tight">
        <MoneyValue value={budget?.available ?? null} tone="auto" />
      </p>
      {budget ? (
        <>
          <p className="text-xs leading-4 text-muted-foreground">
            {t("budgetOf")} <MoneyValue value={budget.limit} />
          </p>
          <Meter
            className="mt-2"
            value={budget.percent}
            tone={tone}
            label={t("budgetUsed")}
          />
          <p className="mt-1 flex items-center justify-between gap-2 text-xs leading-4 text-muted-foreground">
            <span>{planning(`stateShort_${budget.state as "ok"}`)}</span>
            <span className="tabular-nums">
              <Masked>{budget.percent}%</Masked>
            </span>
          </p>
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
      icon={Goal}
      tone="teal"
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
              <p className="flex items-baseline justify-between gap-2 text-xs leading-4">
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                  {goal.name}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  <Masked>{goal.percent ?? 0}%</Masked>
                </span>
              </p>
              <Meter
                className="mt-1"
                value={goal.percent ?? 0}
                tone="teal"
                label={goal.name}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function InsightsBlock() {
  const t = useTranslations("OverviewExtras");
  return (
    <Panel title={t("insightsTitle")} icon={Sparkles}>
      <ServiceUnavailableNotice service="ai" />
    </Panel>
  );
}

export function CategoriesBlock({
  categories,
  hrefOf,
  ratioOf,
  allHref,
}: {
  categories: MonthOverview["categories"];
  hrefOf: (categoryId: string | null) => string;
  ratioOf: (amount: string) => number;
  allHref: string;
}) {
  const t = useTranslations("OverviewExtras");
  const flow = useTranslations("LedgerFlow");
  return (
    <Panel
      title={t("categoriesTitle")}
      description={t("categoriesNote")}
      icon={PieChart}
      tone="primary"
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
}: {
  merchants: MonthOverview["merchants"];
  hrefOf: (name: string) => string;
  allHref: string;
}) {
  const t = useTranslations("OverviewExtras");
  return (
    <Panel
      title={t("merchantsTitle")}
      description={t("merchantsNote")}
      icon={Store}
      tone="sky"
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
