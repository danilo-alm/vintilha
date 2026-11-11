"use client";

import type { FormEvent, ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { usePlanningPageQuery } from "@/lib/private-query";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { RecurrenceEditor } from "@/modules/planning/components/recurrence-editor";
import { ActionButton } from "@/components/forms/action-button";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { CalendarDays, List, Repeat, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { cn } from "@/lib/utils";
import { AgendaRow } from "@/modules/planning/components/agenda-row";
import {
  AgendaCalendar,
  type CalendarChip,
  type CalendarDay,
} from "@/modules/planning/components/agenda-calendar";
import {
  agendaCategories,
  agendaCategory,
  agendaStyle,
} from "@/modules/planning/components/agenda-categories";
import { RecurrenceInsights } from "@/modules/planning/components/recurrence-insights";
import {
  addDays,
  daysInMonthOf,
  isBusinessDay,
  weekday,
} from "@/modules/planning/domain/calendar";
import type { AgendaItem } from "@/modules/planning/application/planning";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";

/** A row's action menu may open past the card's edge. */
const menuRoom = "[&>*]:overflow-visible!";
const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/;
const validDay = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

type Search = {
  view?: string;
  month?: string;
  day?: string;
  from?: string;
  to?: string;
};

function queryOf(input: Search, change: Record<string, string>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...input, ...change }))
    if (typeof value === "string" && value) query.set(key, value);
  return `/app/planning/agenda?${query}`;
}

export function AgendaPageClient({
  input,
  skeleton,
}: {
  input: Search;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const router = useRouter();
  const dayLabel = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const full = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  const filters = new URLSearchParams();
  for (const key of ["view", "month", "from", "to"] as const)
    if (typeof input[key] === "string") filters.set(key, input[key]);
  const query = usePlanningPageQuery("agenda", filters.toString());
  if (query.isError)
    return (
      <>
        <PageHeader title={t("tab_agenda")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {x("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const {
    today,
    agenda,
    recurrences,
    suggestions,
    insights,
    accounts: accountList,
    categories,
  } = query.data;
  const calendarView = input.view === "calendar";
  const month =
    typeof input.month === "string" && validMonth.test(input.month)
      ? input.month
      : today.slice(0, 7);
  const firstDay = `${month}-01`;
  const lastDay = `${month}-${String(daysInMonthOf(Number(month.slice(0, 4)), Number(month.slice(5, 7)))).padStart(2, "0")}`;
  const active = accountList.filter((a) => !a.archived);
  const payable = active.filter((a) => a.currency === "BRL");
  const onFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === "string") next.append(key, value);
    router.push(`/app/planning/agenda?${next}`);
  };
  const versionOf = (id: string) =>
    recurrences.find((r) => r.recurrence.id === id)?.recurrence.version ?? 0;
  const accountName = (id: string) =>
    accountList.find((a) => a.id === id)?.nickname ?? "";
  const rowProps = (item: AgendaItem) => ({
    item,
    today,
    version: versionOf(item.refId),
    accountName: item.occurrence ? accountName(item.occurrence.accountId) : "",
    accounts: payable,
  });

  // ---- calendar ----
  const itemsOn = (date: string) =>
    agenda.items.filter(
      (item) => item.date === date || item.effectiveDate === date,
    );
  const inMonth = (date: string) => date >= firstDay && date <= lastDay;
  const requestedDay =
    typeof input.day === "string" &&
    validDay.test(input.day) &&
    inMonth(input.day)
      ? input.day
      : null;
  const selectedDay =
    requestedDay ??
    (inMonth(today)
      ? today
      : (agenda.items.find((item) => inMonth(item.date))?.date ?? firstDay));
  const gridStart = addDays(firstDay, -weekday(firstDay));
  const gridEnd = addDays(lastDay, 6 - weekday(lastDay));
  const weeks: CalendarDay[][] = [];
  for (let date = gridStart; date <= gridEnd; date = addDays(date, 1)) {
    if (weekday(date) === 0) weeks.push([]);
    const chips: CalendarChip[] = itemsOn(date)
      .map((item) => {
        const debit = item.date !== date;
        return {
          key: `${item.type}-${item.refId}-${item.date}`,
          category: debit ? ("debit" as const) : agendaCategory(item),
          title: debit ? x("debitChip", { name: item.title }) : item.title,
          amount: debit ? null : item.amount,
          sign:
            item.kind === "income"
              ? ("+" as const)
              : item.kind === "expense"
                ? ("−" as const)
                : ("" as const),
          done: item.status === "realized",
        };
      })
      .sort(
        (a, b) =>
          Number(a.category === "debit") - Number(b.category === "debit"),
      );
    weeks.at(-1)!.push({
      date,
      number: Number(date.slice(8, 10)),
      inMonth: inMonth(date),
      today: date === today,
      selected: date === selectedDay,
      business: isBusinessDay(date),
      href: queryOf(input, { view: "calendar", month, day: date }),
      label: [
        full(date),
        x("calendarDayCount", { count: chips.length }),
        ...new Set(chips.map((chip) => x(`category_${chip.category}`))),
      ].join(", "),
      chips,
    });
  }
  const weekdays = weeks[0]!.map((day) => {
    const value = new Date(`${day.date}T12:00:00Z`);
    const named = (style: "short" | "narrow" | "long") =>
      format.dateTime(value, { weekday: style, timeZone: "UTC" });
    return {
      short: named("short"),
      narrow: named("narrow"),
      long: named("long"),
    };
  });
  const selectedItems = itemsOn(selectedDay);

  const sidePanels = [
    <RecurrenceInsights
      key="insights"
      signals={insights.signals}
      similar={insights.similar}
      recurrences={recurrences.map((r) => r.recurrence)}
      accounts={active}
      categories={categories}
      today={today}
    />,
    suggestions.length > 0 && (
      <Panel
        key="suggestions"
        flush
        icon={Sparkles}
        tone="amber"
        title={t("suggestions")}
        description={t("suggestionsNote")}
      >
        <ul className="divide-y divide-divider">
          {suggestions.map((s) => (
            <li key={s.key} className="px-4 py-2.5">
              <p className="text-[13px] font-medium">{s.name}</p>
              <p className="text-xs leading-4 text-muted-foreground">
                {t("suggestionDetail", {
                  count: s.count,
                  day: s.dayOfMonth,
                })}{" "}
                · <MoneyValue value={s.amount} />
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <FormDialog
                  title={`${t("confirmSuggestion")}: ${s.name}`}
                  triggerLabel={t("confirmSuggestion")}
                  triggerVariant="soft"
                  triggerSize="sm"
                  triggerIcon="none"
                  size="lg"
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
                  label={t("dismiss")}
                  reviewHref="/app/planning/agenda"
                />
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    ),
  ];
  const recurrencesPanel = (
    <Panel
      flush={recurrences.length > 0}
      icon={Repeat}
      tone="primary"
      title={t("recurrences")}
      actions={recurrences.length > 0 && <Badge>{recurrences.length}</Badge>}
    >
      {recurrences.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          {t("noRecurrences")}
        </p>
      ) : (
        <ul className="divide-y divide-divider">
          {recurrences.map(({ recurrence: r, next }) => (
            <li key={r.id} className="px-4 py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="min-w-0 text-[13px] leading-5 font-medium">
                  {r.name}
                </p>
                <span
                  className={cn(
                    "text-[13px] font-semibold",
                    r.kind === "income" && "text-success",
                  )}
                >
                  <MoneyValue value={r.amount} />
                </span>
              </div>
              <p className="text-xs leading-4 text-muted-foreground">
                {t("every", {
                  interval: r.interval,
                  unit: t(`unit_${r.unit}`),
                })}{" "}
                · {accountName(r.accountId)}
                {next ? ` · ${t("nextOn", { date: dayLabel(next.date) })}` : ""}
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <Badge tone={r.kind === "income" ? "success" : "rose"}>
                  {t(r.kind)}
                </Badge>
                <Badge tone={r.active ? "primary" : "neutral"}>
                  {t(r.active ? "activeSeries" : "pausedSeries")}
                </Badge>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3">
                <FormDialog
                  title={`${t("edit")}: ${r.name}`}
                  triggerLabel={t("edit")}
                  triggerVariant="outline"
                  triggerSize="sm"
                  triggerIcon="pencil"
                  size="lg"
                >
                  <RecurrenceEditor
                    id={`edit-${r.id}`}
                    mode="edit"
                    recurrence={r}
                    accounts={active}
                    categories={categories}
                    today={today}
                  />
                </FormDialog>
                <FormDialog
                  title={`${t("changeFuture")}: ${r.name}`}
                  triggerLabel={t("changeUpcoming")}
                  triggerVariant="ghost"
                  triggerSize="sm"
                  triggerIcon="none"
                  size="lg"
                >
                  <RecurrenceEditor
                    id={`future-${r.id}`}
                    mode="future"
                    recurrence={r}
                    accounts={active}
                    categories={categories}
                    today={today}
                  />
                </FormDialog>
                <ActionButton
                  endpoint={`/api/planning/recurrences/${r.id}`}
                  body={{
                    action: "setActive",
                    version: r.version,
                    active: !r.active,
                  }}
                  label={t(r.active ? "pause" : "reactivate")}
                  reviewHref="/app/planning/agenda"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  return (
    <>
      <PageHeader
        title={t("tab_agenda")}
        description={t("agendaIntro")}
        actions={
          <FormDialog
            title={t("newRecurrence")}
            triggerLabel={t("newRecurrence")}
            triggerIcon="plus"
            size="lg"
          >
            {active.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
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
        }
      />
      <PlanningTabs current="agenda" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SegmentedNav
          label={x("viewLabel")}
          scroll={false}
          items={[
            {
              href: queryOf(input, { view: "list" }),
              label: x("viewList"),
              current: !calendarView,
              icon: List,
            },
            {
              href: queryOf(input, { view: "calendar" }),
              label: x("viewCalendar"),
              current: calendarView,
              icon: CalendarDays,
            },
          ]}
        />
        {calendarView && (
          <MonthSwitcher
            month={month}
            href={(target) =>
              queryOf(
                { ...input, day: undefined },
                { view: "calendar", month: target },
              )
            }
          />
        )}
      </div>
      {calendarView ? (
        <>
          <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_23rem]">
            <Card className="min-w-0 overflow-hidden">
              <h2 className="sr-only">{x("calendarLabel")}</h2>
              <AgendaCalendar
                label={x("calendarLabel")}
                weekdays={weekdays}
                weeks={weeks}
              />
              <ul className="flex flex-wrap gap-x-3 gap-y-1 border-t border-divider px-4 py-2 text-[11px] leading-4 text-muted-foreground">
                {agendaCategories.map((category) => {
                  const { icon: Icon, text } = agendaStyle[category];
                  return (
                    <li key={category} className="flex items-center gap-1">
                      <Icon
                        aria-hidden="true"
                        className={cn("size-3 shrink-0", text)}
                      />
                      {x(`category_${category}`)}
                    </li>
                  );
                })}
                <li className="flex items-center gap-1">
                  <span
                    aria-hidden="true"
                    className="size-3 shrink-0 rounded-sm border border-divider bg-subtle"
                  />
                  {x("nonBusinessDay")}
                </li>
              </ul>
              <p className="border-t border-divider px-4 py-2 text-[11px] leading-4 text-muted-foreground">
                {t("calendarNote")}
              </p>
            </Card>
            <Panel
              flush={selectedItems.length > 0}
              className={menuRoom}
              icon={CalendarDays}
              tone="sky"
              title={
                <span className="first-letter:uppercase inline-block">
                  {full(selectedDay)}
                </span>
              }
              description={
                selectedItems.length > 0
                  ? x("calendarDayCount", { count: selectedItems.length })
                  : undefined
              }
            >
              <div aria-live="polite">
                {selectedItems.length === 0 ? (
                  <p className="text-[13px] leading-5 text-muted-foreground">
                    {x("dayEmpty")}
                  </p>
                ) : (
                  <ol className="divide-y divide-divider">
                    {selectedItems.map((item) => (
                      <AgendaRow
                        key={`${item.type}-${item.refId}-${item.date}`}
                        {...rowProps(item)}
                        debitOnly={item.date !== selectedDay}
                      />
                    ))}
                  </ol>
                )}
              </div>
            </Panel>
          </div>
          <div className="mt-3 grid items-start gap-3 xl:grid-cols-2">
            <div className="min-w-0 space-y-3">{sidePanels}</div>
            {recurrencesPanel}
          </div>
        </>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_24rem]">
          <Panel
            flush={agenda.items.length > 0}
            className={menuRoom}
            title={t("timeline")}
            description={t("calendarNote")}
            actions={
              <form
                method="get"
                onSubmit={onFilter}
                className="grid w-full grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] items-end gap-2 sm:flex sm:w-auto sm:flex-wrap"
              >
                <Field id="agenda-from" label={t("from")}>
                  <DateField name="from" defaultValue={agenda.from} />
                </Field>
                <Field id="agenda-to" label={t("to")}>
                  <DateField name="to" defaultValue={agenda.to} />
                </Field>
                <Button
                  type="submit"
                  variant="outline"
                  className="col-span-full justify-self-end"
                >
                  {t("apply")}
                </Button>
              </form>
            }
          >
            {agenda.items.length === 0 ? (
              <EmptyState
                className="border-none px-0 py-4"
                icon={CalendarDays}
                tone="sky"
                heading="p"
                title={t("agendaEmpty")}
                description={t("agendaEmptyNote")}
              />
            ) : (
              <ol className="divide-y divide-divider">
                {agenda.items.map((item) => (
                  <AgendaRow
                    key={`${item.type}-${item.refId}-${item.date}`}
                    {...rowProps(item)}
                  />
                ))}
              </ol>
            )}
          </Panel>
          <div className="min-w-0 space-y-3">
            {sidePanels}
            {recurrencesPanel}
          </div>
        </div>
      )}
    </>
  );
}
