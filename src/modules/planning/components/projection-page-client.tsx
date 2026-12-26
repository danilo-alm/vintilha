"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { ShareBar, ShareMark } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateField } from "@/components/ui/date-field";
import { Dropdown, MenuItem } from "@/components/ui/dropdown";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { findInstitution } from "@/modules/institutions/catalog";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { addDays } from "../domain/calendar";
import type { projectionPage } from "../read-models/pages";
import { PlanningFailure } from "./planning-head";
import { SavedScenario } from "./saved-scenario";
import { ScenarioBuilder } from "./scenario-builder";

type View = ReturnType<typeof projectionPage>;
const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

/** "+R$ 10,00" in green, "−R$ 10,00" in red: the sign says the same as the color. */
function Signed({ value, tone = true }: { value: string; tone?: boolean }) {
  const out = value.startsWith("-");
  return (
    <span
      className={cn(
        "whitespace-nowrap",
        tone && (out ? "text-danger" : "text-success"),
      )}
    >
      {!out && "+"}
      <MoneyValue value={value} />
    </span>
  );
}

const chip =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary bg-primary-soft px-3.5 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-9";

/** One line of the account, from what there is to what is left. */
function SumLine({
  label,
  children,
  line,
}: {
  label: ReactNode;
  children: ReactNode;
  /** A line over it: thin before a subtotal, strong before the result. */
  line?: "subtotal" | "total";
}) {
  const total = line === "total";
  return (
    <div
      className={cn(
        "flex min-h-9 items-center justify-between gap-3 text-[15px] leading-5",
        line && "mt-1 pt-1",
        line === "subtotal" && "border-t border-divider",
        total && "border-t-2 border-foreground text-base font-semibold",
      )}
    >
      <dt className={cn("min-w-0", !total && "text-muted-foreground")}>
        {label}
      </dt>
      <dd
        className={cn(
          "shrink-0",
          total ? "text-[17px] font-semibold" : "font-medium",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

function AccountRows({
  view,
  accounts,
}: {
  view: View["view"];
  accounts: View["accounts"];
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const day = useDayMonth();
  const rows = view.accounts.changed;
  const markOf = (id: string | null) => {
    const account = accounts.find((one) => one.id === id);
    const bank = findInstitution(account?.institutionId ?? null);
    return (
      <InstitutionMark
        size="sm"
        accent={bank?.accent}
        secondaryAccent={bank?.secondaryAccent}
        logo={bank?.logo}
        icon={account && accountIcon(account)}
      />
    );
  };
  const nameOf = (row: (typeof rows)[number]) =>
    row.accountId ? row.name : p("noAccountLine");
  const until = day(view.projection.until);
  const cell = (value: string) =>
    isZero(value) ? (
      <span className="text-muted-foreground">{p("nothing")}</span>
    ) : (
      <Signed value={value} />
    );
  return (
    <div className="@container">
      <ul className="@3xl:hidden">
        {rows.map((row) => (
          <li
            key={row.accountId ?? "none"}
            className="flex items-center gap-3 border-b border-divider py-3 last:border-b-0"
          >
            {markOf(row.accountId)}
            <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
              {nameOf(row)}
              {row.deficit && (
                <Badge tone="danger" className="ms-1.5">
                  {t("deficit")}
                </Badge>
              )}
            </span>
            <span className="shrink-0 text-end">
              <span className="sr-only">{until}: </span>
              <MoneyValue
                value={row.projected}
                tone="auto"
                className="block text-base leading-5 font-semibold"
              />
              <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
                {p.rich("todayAmount", {
                  amount: () => <MoneyValue value={row.balance} />,
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <table className="hidden w-full text-[15px] leading-5 @3xl:table">
        <caption className="sr-only">{p("inEachAccount")}</caption>
        <thead>
          <tr className="border-b border-foreground text-[13px] text-muted-foreground [&>th]:pb-2 [&>th]:font-normal">
            <th scope="col" className="text-start">
              {t("account")}
            </th>
            <th scope="col" className="text-end">
              {p("todayColumn")}
            </th>
            <th scope="col" className="text-end">
              {p("comesIn")}
            </th>
            <th scope="col" className="text-end">
              {p("goesOut")}
            </th>
            {view.deductReservations && (
              <th scope="col" className="text-end">
                {t("nav_goals")}
              </th>
            )}
            <th scope="col" className="text-end">
              {until}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.accountId ?? "none"}
              className="border-t border-divider [&>td]:py-3.5 [&>td]:ps-3 [&>td]:text-end [&>td]:text-sm [&>td]:font-medium [&>td]:whitespace-nowrap"
            >
              <th scope="row" className="w-[28%] text-start font-medium">
                {nameOf(row)}
                {row.deficit && (
                  <Badge tone="danger" className="ms-1.5">
                    {t("deficit")}
                  </Badge>
                )}
              </th>
              <td>
                <MoneyValue value={row.balance} tone="auto" />
              </td>
              <td>{cell(row.in)}</td>
              <td>{cell(row.out)}</td>
              {view.deductReservations && (
                <td>
                  {isZero(row.reserved) ? (
                    cell(row.reserved)
                  ) : (
                    <span className="text-today">
                      {"\u2212"}
                      <MoneyValue value={row.reserved} />
                    </span>
                  )}
                </td>
              )}
              <td className="text-[15px]! font-semibold">
                <MoneyValue value={row.projected} tone="auto" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProjectionPageClient({
  input,
  skeleton,
}: {
  input: { until?: string; reserve?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const router = useRouter();
  const day = useDayMonth();
  const invoice = useInvoiceTitle();
  const [picking, setPicking] = useState(false);
  const filters = new URLSearchParams();
  if (typeof input.until === "string") filters.set("until", input.until);
  if (input.reserve === "no") filters.set("reserve", "no");
  const query = usePlanningPage("projection", filters.toString());
  if (query.error) return <PlanningFailure onRetry={() => query.retry()} />;
  if (!query.data) return skeleton;
  const { view, scenarios, categories, accounts, cards } = query.data;
  const { projection, split, lines, deductReservations } = view;
  const { consolidated } = projection;
  const { until } = projection;
  const go = (change: { until?: string | null; reserve?: "no" | null }) => {
    const next = new URLSearchParams(filters);
    for (const [key, value] of Object.entries(change))
      if (value) next.set(key, value);
      else next.delete(key);
    const text = next.toString();
    router.push(`/app/planning/projection${text ? `?${text}` : ""}`, {
      scroll: false,
    });
  };
  const longDay = format.dateTime(new Date(`${until}T12:00:00Z`), {
    day: "numeric",
    month: "long",
    ...(until.startsWith(view.today.slice(0, 4)) ||
    until <= addDays(view.today, 60)
      ? {}
      : { year: "numeric" }),
    timeZone: "UTC",
  });
  const lineName = (line: (typeof lines)[number]) => {
    if (line.refId === null || (line.name === null && line.kind !== "invoice"))
      return p(`many_${line.kind}`, { count: line.count });
    const name =
      line.kind === "invoice"
        ? invoice(
            cards.find(({ id }) => id === line.refId)?.institutionId ?? null,
          )
        : (line.name ?? "");
    return line.date
      ? p("lineOn", { name, date: day(line.date) })
      : p("lineTimes", { name, count: line.count });
  };
  const salary = String(
    lines.some(
      ({ kind, name }) =>
        kind === "income" && /^(sal[áa]rio|salary)\b/iu.test(name ?? ""),
    ),
  );
  const untilName =
    view.automaticUntil && view.nextIncome
      ? p("untilIncome", { salary })
      : p("untilShort", { date: day(until) });
  const reserving = deductReservations && !isZero(consolidated.reserved);
  const freeLabel = p(deductReservations ? "freeOn" : "inAccountsOn", {
    date: longDay,
  });
  const onDate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const chosen = new FormData(event.currentTarget).get("until");
    setPicking(false);
    if (typeof chosen === "string" && chosen) go({ until: chosen });
  };
  const arrow = <ChevronDown aria-hidden="true" className="size-3.5" />;
  const still = view.accounts.still;
  return (
    <>
      <Anchor
        moment={until.slice(0, 7)}
        bodyClassName="grid items-center gap-x-14 gap-y-4 lg:grid-cols-2"
      >
        <div className="min-w-0">
          <AnchorFigure
            label={freeLabel}
            value={<MoneyValue value={consolidated.projected} tone="auto" />}
            help={t("projectionNote")}
          />
          <div className="mt-4 flex flex-wrap gap-2 lg:mt-5">
            <Dropdown
              label={`${p("untilWhenMenu")}: ${untilName}`}
              align="start"
              triggerClassName={chip}
              trigger={
                <>
                  {untilName}
                  {arrow}
                </>
              }
            >
              {(close) => {
                const item = (value: string | null, label: string) => (
                  <MenuItem
                    key={label}
                    checked={
                      !picking &&
                      (value === null
                        ? view.automaticUntil
                        : until === value) &&
                      (value === null || !view.automaticUntil)
                    }
                    onSelect={() => {
                      setPicking(false);
                      go({ until: value });
                      close();
                    }}
                  >
                    {label}
                  </MenuItem>
                );
                return (
                  <>
                    {item(
                      null,
                      view.nextIncome
                        ? p("untilIncome", { salary })
                        : p("inDays", { days: 30 }),
                    )}
                    {[60, 90, 180, 365].map((days) =>
                      item(addDays(view.today, days), p("inDays", { days })),
                    )}
                    <MenuItem
                      checked={picking}
                      onSelect={() => {
                        setPicking(true);
                        close();
                      }}
                    >
                      {p("otherDate")}
                    </MenuItem>
                  </>
                );
              }}
            </Dropdown>
            <Dropdown
              label={`${p("goalsMenu")}: ${p(deductReservations ? "deductGoals" : "keepGoals")}`}
              align="start"
              triggerClassName={chip}
              trigger={
                <>
                  {p(deductReservations ? "deductGoals" : "keepGoals")}
                  {arrow}
                </>
              }
            >
              {(close) =>
                ([true, false] as const).map((deduct) => (
                  <MenuItem
                    key={String(deduct)}
                    checked={deduct === deductReservations}
                    onSelect={() => {
                      go({ reserve: deduct ? null : "no" });
                      close();
                    }}
                  >
                    {p(deduct ? "deductGoals" : "keepGoals")}
                  </MenuItem>
                ))
              }
            </Dropdown>
          </div>
          {picking && (
            <form
              method="get"
              onSubmit={onDate}
              className="mt-3 flex items-end gap-2"
            >
              <Field id="until" label={t("until")} className="min-w-0 flex-1">
                <DateField
                  key={until}
                  name="until"
                  autoFocus
                  defaultValue={until}
                />
              </Field>
              <Button type="submit" variant="soft">
                {t("apply")}
              </Button>
            </form>
          )}
          {split && (
            <>
              <ShareBar
                className="mt-4 lg:mt-5"
                size="xl"
                parts={[
                  { key: "free", share: split.shares.free, fill: "trail" },
                  {
                    key: "reserved",
                    share: split.shares.reserved,
                    fill: "today",
                  },
                ]}
              />
              <ul className="mt-3 space-y-1.5 text-[15px] leading-5">
                <li className="flex items-center gap-2.5">
                  <ShareMark fill="trail" />
                  <span className="min-w-0 flex-1">
                    {p(deductReservations ? "free" : "inTheAccounts")}
                  </span>
                  <MoneyValue
                    value={consolidated.projected}
                    className="font-semibold"
                  />
                </li>
                {reserving && (
                  <li className="flex items-center gap-2.5">
                    <ShareMark fill="today" />
                    <span className="min-w-0 flex-1">{p("savedForGoals")}</span>
                    <MoneyValue
                      value={consolidated.reserved}
                      className="font-semibold"
                    />
                  </li>
                )}
              </ul>
            </>
          )}
        </div>
        <div className="min-w-0 max-lg:border-t max-lg:border-divider max-lg:pt-3.5">
          <h2 className="mb-1.5 text-[15px] leading-5 font-semibold">
            {p("howItGets")}
          </h2>
          <dl>
            <SumLine label={p("accountsToday")}>
              <MoneyValue value={consolidated.balance} tone="auto" />
            </SumLine>
            {lines.map((line) => (
              <SumLine key={line.key} label={lineName(line)}>
                <Signed value={line.amount} />
              </SumLine>
            ))}
            {reserving && split && (
              <>
                <SumLine
                  line="subtotal"
                  label={p("inAccountsOn", { date: day(until) })}
                >
                  <MoneyValue value={split.subtotal} tone="auto" />
                </SumLine>
                <SumLine label={p("savedForGoals")}>
                  <span className="whitespace-nowrap text-today">
                    {"\u2212"}
                    <MoneyValue value={consolidated.reserved} />
                  </span>
                </SumLine>
              </>
            )}
            <SumLine
              line="total"
              label={p(deductReservations ? "free" : "inTheAccounts")}
            >
              <MoneyValue value={consolidated.projected} tone="auto" />
            </SumLine>
          </dl>
        </div>
      </Anchor>
      {projection.limitations.map((code) => (
        <Notice key={code} tone="warning" className="mt-3">
          {t(`limit_${code}`)}
        </Notice>
      ))}
      <div className="mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_18.75rem]">
        <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:py-5.5">
          <section>
            <BlockTitle
              title={p("inEachAccount")}
              note={p(
                deductReservations ? "inEachAccountNote" : "inEachAccountAll",
                { date: longDay },
              )}
            />
            <div className="mt-2">
              {view.accounts.changed.length > 0 && (
                <AccountRows view={view} accounts={accounts} />
              )}
              {still && (
                <p className="mt-3 text-[13px] leading-[1.125rem] text-muted-foreground">
                  {p.rich("unchanged", {
                    count: still.names.length,
                    names: format.list(still.names),
                    amount: () => <MoneyValue value={still.total} />,
                  })}
                </p>
              )}
              {accounts.length === 0 && (
                <Button asChild variant="soft">
                  <Link href="/app/accounts">{t("openAccounts")}</Link>
                </Button>
              )}
            </div>
          </section>
        </Card>
        <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
          <section>
            <BlockTitle title={p("whatIf")} />
            <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
              {p("whatIfNote")}
            </p>
            <div className="mt-3">
              <FormDialog
                title={t("newScenario")}
                triggerLabel={t("newScenario")}
                fill
                triggerIcon="none"
              >
                <ScenarioBuilder
                  categories={categories}
                  month={view.today.slice(0, 7)}
                />
              </FormDialog>
            </div>
            {scenarios.active.length > 0 && (
              <>
                <h3 className="mt-5 text-sm leading-5 font-semibold">
                  {t("savedScenarios")}
                </h3>
                <ul>
                  {scenarios.active.map((scenario) => (
                    <SavedScenario
                      key={scenario.id}
                      scenario={scenario}
                      categories={categories}
                      month={view.today.slice(0, 7)}
                      summary={t("scenarioSummary", {
                        horizon: scenario.horizon,
                        count: scenario.adjustments.length,
                      })}
                    />
                  ))}
                </ul>
              </>
            )}
          </section>
        </Card>
      </div>
    </>
  );
}
