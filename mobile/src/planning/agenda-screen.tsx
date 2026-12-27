import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { useAgendaTitles } from "@/modules/planning/components/agenda-words";
import { addDays } from "@/modules/planning/domain/calendar";
import {
  agendaTotals,
  joinClosings,
  type AgendaLine,
} from "@/modules/planning/read-models/agenda";
import { calendarWeeks } from "@/modules/planning/read-models/pages";
import { DateField, FieldGroup } from "~/forms/fields";
import { AgendaCalendar } from "~/planning/agenda-calendar";
import { Flow, useAgendaItems } from "~/planning/agenda-items";
import {
  Insights,
  SeriesList,
  type Agenda as Data,
} from "~/planning/agenda-panels";
import { Chips, Fold } from "~/planning/parts";
import { Timeline } from "~/ui/charts";
import { PlanningTitle, useAreaStrip } from "~/planning/area";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import {
  Button,
  Card,
  LoadError,
  Loading,
  Notice,
  Panel,
  Screen,
} from "~/ui/layout";
import { Text } from "~/ui/text";

/** Until the next income and the month it arrives in; the months after them are one line each. */
const openSections = 2;

export function AgendaScreen() {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const query = usePlanningPage(
    "agenda",
    new URLSearchParams(
      view === "calendar"
        ? { view, ...(start && { start }) }
        : { ...(range ?? {}) },
    ).toString(),
  );
  const { data } = query;
  const strip = useAreaStrip();
  const title = <PlanningTitle>{t("nav_agenda")}</PlanningTitle>;
  if (query.error)
    return (
      <>
        {title}
        <LoadError head={strip} retry={query.retry} />
      </>
    );
  if (!data)
    return (
      <>
        {title}
        <Loading head={strip} blocks={[32, 420, 260]} />
      </>
    );
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        {strip}
        <Chips
          label={x("viewLabel")}
          options={[
            { value: "list", label: x("viewList") },
            { value: "calendar", label: x("viewCalendar") },
          ]}
          value={view}
          onChange={setView}
        />
        {view === "calendar" ? (
          <Calendar data={data} onMove={setStart} />
        ) : (
          <>
            <List data={data} />
            <Range
              key={`${data.agenda.from}-${data.agenda.to}`}
              data={data}
              onChange={setRange}
            />
            <Insights data={data} />
            <SeriesList data={data} />
          </>
        )}
      </Screen>
      <FloatingAdd
        add={{
          label: t("newRecurrence"),
          href: "/sheet/planning/recurrences/new",
        }}
      />
    </>
  );
}

/** What is due before the next income, and then each month. */
function List({ data }: { data: Data }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const day = useDayMonth();
  const titles = useAgendaTitles(data.today);
  const line = useAgendaItems(data.today);
  const { sections, agenda, chosen, today } = data;
  // Only the list joins them: in the calendar each date stays on its own day.
  const shown = joinClosings(sections, today);
  const later = shown.slice(openSections);
  return (
    <>
      {chosen && (
        <Text
          size="small"
          tone="muted-foreground"
          style={{ paddingHorizontal: spacing[4] }}
        >
          {x("agendaRange", { from: day(agenda.from), to: day(agenda.to) })}
        </Text>
      )}
      {shown.length === 0 && (
        <Card style={{ gap: spacing[2] }}>
          <Text size="heading" weight="semibold">
            {t("agendaEmpty")}
          </Text>
          <Text tone="muted-foreground">{t("agendaEmptyNote")}</Text>
        </Card>
      )}
      {shown.slice(0, openSections).map((section) => (
        <Panel key={section.key} title={titles.section(section)}>
          <Flow totals={section} />
          <Timeline items={section.items.map((item) => line(item))} />
        </Panel>
      ))}
      {later.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {later.map((section, index) => (
            <Fold
              key={section.key}
              title={titles.section(section)}
              note={<Flow totals={section} />}
              last={index === later.length - 1}
            >
              <Timeline
                items={section.items.map((item) => line(item, false))}
              />
            </Fold>
          ))}
        </Card>
      )}
    </>
  );
}

/** Another period, closed until one asks for it. */
function Range({
  data,
  onChange,
}: {
  data: Data;
  onChange: (range: { from: string; to: string } | null) => void;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const [open, setOpen] = useState(data.chosen);
  const [from, setFrom] = useState(data.agenda.from);
  const [to, setTo] = useState(data.agenda.to);
  if (!open)
    return (
      <Button
        variant="ghost"
        title={p("otherPeriod")}
        onPress={() => setOpen(true)}
      />
    );
  return (
    <View style={{ gap: spacing[2] }}>
      <FieldGroup title={p("otherPeriod")}>
        <DateField
          label={t("from")}
          value={from}
          onChange={(value) => {
            setFrom(value);
            // The reading takes a year at most, and never backwards.
            if (to < value || to > addDays(value, 366))
              setTo(addDays(value, 60));
          }}
        />
        <DateField
          label={t("to")}
          value={to}
          min={from}
          max={addDays(from, 366)}
          onChange={setTo}
        />
      </FieldGroup>
      <Button
        variant="soft"
        title={t("apply")}
        onPress={() => onChange({ from, to })}
      />
      {data.chosen && (
        <Button
          variant="ghost"
          title={p("nextDays")}
          onPress={() => onChange(null)}
        />
      )}
    </View>
  );
}

function Calendar({
  data,
  onMove,
}: {
  data: Data;
  onMove: (start: string) => void;
}) {
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const { today, start, agenda } = data;
  const titles = useAgendaTitles(today);
  const line = useAgendaItems(today);
  const [picked, setPicked] = useState<string | null>(null);
  const inside = (date: string) =>
    date >= start && date < addDays(start, calendarWeeks * 7);
  const next = agenda.items.find(
    ({ effectiveDate }) =>
      inside(effectiveDate) && (!inside(today) || effectiveDate >= today),
  );
  const selected =
    picked && inside(picked)
      ? picked
      : (next?.effectiveDate ?? (inside(today) ? today : start));
  const items = agenda.items.filter(
    (item: AgendaLine) => item.effectiveDate === selected,
  );
  return (
    <>
      <AgendaCalendar
        start={start}
        today={today}
        selected={selected}
        items={agenda.items}
        stateOf={(item) => line(item, false).state ?? "plan"}
        titleOf={titles.day}
        onSelect={setPicked}
        onMove={onMove}
      />
      <Panel title={titles.day(selected)}>
        {items.length ? (
          <>
            <Flow totals={agendaTotals(items)} />
            <Timeline items={items.map((item) => line(item))} />
          </>
        ) : (
          <Text tone="muted-foreground">{x("dayEmpty")}</Text>
        )}
      </Panel>
      <Notice tone="neutral">{p("calendarNote")}</Notice>
    </>
  );
}
