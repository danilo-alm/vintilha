"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePlanningPage } from "@/lib/entity-selectors";
import { ActionButton } from "@/components/forms/action-button";
import { StateDot } from "@/components/financial/state-dot";
import { Timeline } from "@/components/financial/timeline";
import { AgendaIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateField } from "@/components/ui/date-field";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { MotionList } from "@/components/ui/motion-list";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { addDays, isBusinessDay, weekday } from "../domain/calendar";
import {
  agendaTotals,
  type AgendaLine,
  type AgendaSection,
} from "../read-models/agenda";
import { calendarWeeks } from "../read-models/pages";
import {
  AgendaActions,
  agendaHref,
  type AgendaContext,
} from "./agenda-actions";
import { AgendaCalendar, type CalendarDay } from "./agenda-calendar";
import { AgendaAmount, useAgendaText } from "./agenda-item";
import { PlanningFailure, PlanningTools } from "./planning-head";
import { RecurrenceEditor } from "./recurrence-editor";
import { RecurrenceInsights } from "./recurrence-insights";
import { RecurrenceList } from "./recurrence-list";

const validDay = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** On a phone the last piece of the list starts with these; the rest comes on demand. */
const firstLines = 5;

type Search = {
  view?: string;
  month?: string;
  start?: string;
  day?: string;
  from?: string;
  to?: string;
};

function queryOf(input: Search, change: Search) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...input, ...change }))
    if (typeof value === "string" && value) query.set(key, value);
  return `/app/planning/agenda?${query}`;
}

/** "Entram R$ 7.860,00 e saem R$ 9.230,98", or only the side that exists. */
function Flow({ totals }: { totals: { in: string; out: string } }) {
  const t = useTranslations("Plans");
  const zero = (value: string) => /^0+(\.0+)?$/.test(value);
  const key = zero(totals.in)
    ? zero(totals.out)
      ? null
      : "flowOut"
    : zero(totals.out)
      ? "flowIn"
      : "flowBoth";
  return (
    key && (
      <>
        {t.rich(key, {
          in: () => <MoneyValue value={totals.in} />,
          out: () => <MoneyValue value={totals.out} />,
        })}
      </>
    )
  );
}

const keyOf = (item: AgendaLine) => `${item.type}-${item.refId}-${item.date}`;

export function AgendaPageClient({
  input,
  skeleton,
}: {
  input: Search;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const router = useRouter();
  const dayMonth = useDayMonth();
  const monthName = useMonthName();
  const [opened, setOpened] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  const [ranging, setRanging] = useState(false);
  const full = (value: string) => {
    const text = format.dateTime(new Date(`${value}T12:00:00Z`), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
    return (text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1)).replace(
      "-feira",
      "",
    );
  };
  const filters = new URLSearchParams();
  for (const key of ["view", "month", "start", "from", "to"] as const)
    if (typeof input[key] === "string") filters.set(key, input[key]);
  const query = usePlanningPage("agenda", filters.toString());
  const text = useAgendaText(query.data?.today ?? "");
  if (query.error) return <PlanningFailure onRetry={() => query.retry()} />;
  if (!query.data) return skeleton;
  const {
    today,
    start,
    agenda,
    sections,
    chosen,
    recurrences,
    series,
    suggestions,
    insights,
    accounts: accountList,
    categories,
  } = query.data;
  const calendarView = input.view === "calendar";
  const active = accountList.filter((account) => !account.archived);
  const context: AgendaContext = {
    today,
    accounts: active.filter((account) => account.currency === "BRL"),
    versionOf: (id) =>
      recurrences.find(({ recurrence }) => recurrence.id === id)?.recurrence
        .version ?? 0,
    iconOf: (id, kind) =>
      categories.find((category) => category.id === id)?.icon ??
      (kind === "income" ? "cash" : "uncategorized"),
  };
  const monthTitle = (month: string) => {
    // The agenda looks at the next months: the year only matters when it is far.
    const near =
      month <= addDays(today, 330).slice(0, 7) && month >= today.slice(0, 7);
    const name = monthName(month, near ? "bare" : "long");
    return name.charAt(0).toLocaleUpperCase("pt-BR") + name.slice(1);
  };
  const longDay = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const sectionTitle = (section: AgendaSection) =>
    section.until
      ? p("sectionUntil", { date: longDay(section.until) })
      : section.through
        ? p("sectionThrough", {
            month: monthTitle(section.month),
            day: Number(section.through.slice(8)),
          })
        : p("sectionMonth", {
            month: monthTitle(section.month),
            salary: String(
              /^(sal[áa]rio|salary)\b/iu.test(section.income ?? ""),
            ),
          });
  const line = (item: AgendaLine, inSight: boolean) => {
    const key = keyOf(item);
    const base = text.line(item);
    const href = agendaHref(item);
    // What is due next has its action in sight; the rest opens it on demand.
    const actionable =
      item.type === "occurrence" ||
      (item.type === "invoice-due" && item.invoice !== null);
    if (!actionable) return { ...base, href: href ?? undefined };
    const action = <AgendaActions item={item} context={context} />;
    if (inSight && item.status !== "realized")
      return { ...base, href: href ?? undefined, action };
    return {
      ...base,
      onToggle: () => setOpened(opened === key ? null : key),
      expanded: opened === key,
      action: opened === key ? action : undefined,
    };
  };

  // ---- calendar ----
  const end = addDays(start, calendarWeeks * 7 - 1);
  const itemsOn = (date: string) =>
    agenda.items.filter((item) => item.effectiveDate === date);
  const inside = (date: string) => date >= start && date <= end;
  const selectedDay =
    typeof input.day === "string" &&
    validDay.test(input.day) &&
    inside(input.day)
      ? input.day
      : inside(today)
        ? (agenda.items.find(
            (item) => item.effectiveDate >= today && inside(item.effectiveDate),
          )?.effectiveDate ?? today)
        : (agenda.items.find((item) => inside(item.effectiveDate))
            ?.effectiveDate ?? start);
  const weeks: CalendarDay[][] = Array.from(
    { length: calendarWeeks },
    (_, week) =>
      Array.from({ length: 7 }, (_, index) => {
        const date = addDays(start, week * 7 + index);
        const items = itemsOn(date);
        return {
          date,
          number: Number(date.slice(8, 10)),
          month:
            date === start || date.endsWith("-01")
              ? monthName(date, "short")
              : null,
          past: date < today,
          today: date === today,
          selected: date === selectedDay,
          business: weekday(date) % 6 !== 0,
          href: queryOf(input, { view: "calendar", start, day: date }),
          label: [
            full(date),
            x("calendarDayCount", { count: items.length }),
            ...items.map(text.title),
            ...(isBusinessDay(date) ? [] : [x("nonBusinessDay")]),
          ].join(", "),
          chips: items.map((item) => ({
            key: keyOf(item),
            title: text.title(item),
            state: text.state(item),
            amount: item.kind && <AgendaAmount item={item} />,
          })),
        };
      }),
  );
  const weekdays = weeks[0]!.map((day) => {
    const value = new Date(`${day.date}T12:00:00Z`);
    const named = (style: "short" | "long") =>
      format
        .dateTime(value, { weekday: style, timeZone: "UTC" })
        .replace(".", "");
    return { short: named("short"), long: named("long") };
  });
  const selectedItems = itemsOn(selectedDay);
  const weeksHref = (shift: number) =>
    queryOf(input, {
      view: "calendar",
      month: "",
      day: "",
      start: addDays(start, shift * calendarWeeks * 7),
    });

  const viewNav = (
    <SegmentedNav
      label={x("viewLabel")}
      scroll={false}
      items={[
        {
          href: queryOf(input, { view: "list" }),
          label: x("viewList"),
          current: !calendarView,
        },
        {
          href: queryOf(input, { view: "calendar" }),
          label: x("viewCalendar"),
          current: calendarView,
        },
      ]}
    />
  );
  const create = (short: boolean) => (
    <FormDialog
      title={t("newRecurrence")}
      triggerLabel={t("newRecurrence")}
      triggerShort={short ? p("newShort") : undefined}
      triggerIcon="plus"
    >
      {active.length === 0 ? (
        <p className="text-[15px] leading-6 text-muted-foreground">
          {t("needAccount")}
        </p>
      ) : (
        <RecurrenceEditor
          id="new-recurrence"
          mode="create"
          accounts={active}
          categories={categories}
          today={today}
        />
      )}
    </FormDialog>
  );

  const insightsPanel = (
    <RecurrenceInsights
      signals={insights.signals}
      similar={insights.similar}
      recurrences={recurrences.map(({ recurrence }) => recurrence)}
      accounts={active}
      categories={categories}
      today={today}
    />
  );
  const suggestionsPanel = suggestions.length > 0 && (
    <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
      <section>
        <BlockTitle title={p("suggestions")} />
        <MotionList className="mt-0.5">
          {suggestions.map((s) => {
            const currency =
              accountList.find(({ id }) => id === s.accountId)?.currency ??
              "BRL";
            return (
              <li
                key={s.key}
                className="border-b border-divider py-3 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                      {s.name}
                    </p>
                    <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                      {p("suggestionDetail", {
                        count: s.count,
                        day: s.dayOfMonth,
                      })}
                    </p>
                  </div>
                  <MoneyValue
                    value={s.amount}
                    currency={currency}
                    className="shrink-0 text-[15px] leading-5 font-semibold"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <FormDialog
                    title={t("newRecurrence")}
                    triggerLabel={p("suggestionCreate")}
                    triggerVariant="soft"
                    triggerSize="sm"
                    triggerIcon="none"
                  >
                    <RecurrenceEditor
                      id={`suggestion-${s.key.length}-${s.dayOfMonth}-${s.amount}`}
                      mode="create"
                      prefill={{
                        name: s.name,
                        kind: s.kind,
                        amount: s.amount,
                        amountType: "estimated",
                        unit: "month",
                        interval: 1,
                        startDate: s.lastDate,
                        accountId: s.accountId,
                        endDate: null,
                        categoryId: null,
                      }}
                      accounts={active}
                      categories={categories}
                      today={today}
                    />
                  </FormDialog>
                  <ActionButton
                    endpoint="/api/planning/suggestions"
                    method="POST"
                    body={{ key: s.key, signature: s.signature }}
                    label={x("insightDismiss")}
                    variant="text"
                    reviewHref="/app/planning/agenda"
                  />
                </div>
              </li>
            );
          })}
        </MotionList>
      </section>
    </Card>
  );
  const seriesPanel = (
    <RecurrenceList
      monthly={series.monthly}
      others={series.others}
      bills={series.bills}
      accounts={active}
      categories={categories}
      today={today}
    />
  );

  const onRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === "string") next.append(key, value);
    setRanging(false);
    router.push(`/app/planning/agenda?${next}`, { scroll: false });
  };
  const range = (
    <div className="mt-3 border-t border-divider pt-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <Button
          variant="text"
          aria-expanded={ranging}
          aria-controls="agenda-range"
          onClick={() => setRanging(!ranging)}
        >
          {p("otherPeriod")}
        </Button>
        {chosen && (
          <Button asChild variant="text">
            <Link href="/app/planning/agenda" scroll={false}>
              {p("nextDays")}
            </Link>
          </Button>
        )}
      </div>
      <form
        id="agenda-range"
        method="get"
        hidden={!ranging}
        onSubmit={onRange}
        className="grid grid-cols-2 items-end gap-2 pt-1 sm:flex [&[hidden]]:hidden"
      >
        <Field id="agenda-from" label={t("from")}>
          <DateField key={agenda.from} name="from" defaultValue={agenda.from} />
        </Field>
        <Field id="agenda-to" label={t("to")}>
          <DateField key={agenda.to} name="to" defaultValue={agenda.to} />
        </Field>
        <Button type="submit" variant="soft" className="col-span-full">
          {t("apply")}
        </Button>
      </form>
    </div>
  );

  const list = (
    <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:py-5.5">
      {chosen && (
        <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
          {x("agendaRange", {
            from: dayMonth(agenda.from),
            to: dayMonth(agenda.to),
          })}
        </p>
      )}
      {sections.length === 0 ? (
        <EmptyState
          className="border-none p-4"
          icon={AgendaIcon}
          title={t("agendaEmpty")}
          description={t("agendaEmptyNote")}
        />
      ) : (
        sections.map((section, index) => {
          const last = index === sections.length - 1;
          const short =
            last &&
            index > 0 &&
            !whole &&
            section.items.length > firstLines + 1;
          return (
            <section key={section.key} className={cn(index > 0 && "mt-5.5")}>
              <BlockTitle
                title={sectionTitle(section)}
                note={<Flow totals={section} />}
              />
              <Timeline
                items={section.items.map((item) =>
                  line(item, section.until !== null || index === 0),
                )}
                phoneLimit={short ? firstLines : undefined}
              />
              {short && (
                <Button
                  variant="soft"
                  className="mt-1 w-full sm:hidden"
                  onClick={() => setWhole(true)}
                >
                  {p("restOf", { month: monthName(section.month, "bare") })}
                </Button>
              )}
            </section>
          );
        })
      )}
      {range}
    </Card>
  );

  const calendar = (
    <Card className="min-w-0 px-2 py-3 sm:p-5 sm:pt-4">
      <div className="flex items-center justify-between gap-2 px-1 pb-2">
        <h2 className="text-base leading-6 font-semibold">
          {p("calendarRange", { from: dayMonth(start), to: dayMonth(end) })}
        </h2>
        <div className="flex">
          <Button asChild variant="ghost" size="icon">
            <Link
              href={weeksHref(-1)}
              scroll={false}
              aria-label={p("weeksBefore")}
            >
              <ChevronLeft aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon">
            <Link
              href={weeksHref(1)}
              scroll={false}
              aria-label={p("weeksAfter")}
            >
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
      <div>
        <AgendaCalendar
          label={x("calendarLabel")}
          weekdays={weekdays}
          weeks={weeks}
        />
        <SwitchMotion value={start} />
      </div>
      <p className="mt-3 px-1 text-[13px] leading-[1.125rem] text-muted-foreground max-sm:hidden">
        {p("calendarNote")}
      </p>
    </Card>
  );
  const dayCard = (
    <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
      <section aria-live="polite">
        <BlockTitle
          title={full(selectedDay)}
          note={<Flow totals={agendaTotals(selectedItems)} />}
        />
        {selectedItems.length === 0 ? (
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
            {x("dayEmpty")}
          </p>
        ) : (
          <MotionList as="ol" of={selectedDay}>
            {selectedItems.map((item) => {
              const href = agendaHref(item);
              const badge = text.badge(item);
              const title = (
                <span className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                  {text.title(item)}
                </span>
              );
              return (
                <li
                  key={keyOf(item)}
                  className="flex gap-2.5 border-b border-divider py-3 last:border-b-0 last:pb-0"
                >
                  <StateDot state={text.state(item)} className="mt-1.25" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        {href ? (
                          <Link href={href} className="hover:underline">
                            {title}
                          </Link>
                        ) : (
                          title
                        )}
                        <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                          {badge && <span className="me-1.5">{badge}</span>}
                          {text.note(item)}
                        </p>
                      </div>
                      {item.kind && (
                        <span className="shrink-0 text-[15px] leading-5 font-semibold">
                          <AgendaAmount item={item} />
                        </span>
                      )}
                    </div>
                    {item.kind && (
                      <div className="mt-2.5">
                        <AgendaActions item={item} context={context} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </MotionList>
        )}
      </section>
    </Card>
  );

  return (
    <>
      <PlanningTools
        tools={
          <>
            {viewNav}
            {create(false)}
          </>
        }
        compact={
          <div className="flex items-center justify-between gap-3">
            {viewNav}
            {create(true)}
          </div>
        }
      />
      {calendarView ? (
        <>
          <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_20.625rem]">
            {calendar}
            {dayCard}
          </div>
        </>
      ) : (
        <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
          {list}
          <div className="min-w-0 space-y-3 sm:space-y-4">
            {insightsPanel}
            {suggestionsPanel}
            {seriesPanel}
          </div>
        </div>
      )}
    </>
  );
}
