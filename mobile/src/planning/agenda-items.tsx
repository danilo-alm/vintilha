import { View } from "react-native";
import { useTranslations } from "use-intl";
import {
  agendaHref,
  agendaKey,
  flowKey,
  useAgendaWords,
} from "@/modules/planning/components/agenda-words";
import type { AgendaLine } from "@/modules/planning/read-models/agenda";
import type { TimelineItem } from "~/ui/charts";
import { InstitutionMark } from "~/ui/icon";
import { Badge } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

/** What comes in is green with a plus; what goes out has a minus. */
function AgendaAmount({ item }: { item: AgendaLine }) {
  return (
    <Money
      weight="semibold"
      value={item.amount}
      sign={
        item.kind === "income"
          ? "plus"
          : item.kind === "expense"
            ? "minus"
            : undefined
      }
      tone={item.kind === "income" ? "success" : undefined}
      style={{ flexShrink: 0 }}
    />
  );
}

/** The date of a series opens in a sheet; an invoice and a goal have a page of their own. */
export const occurrenceHref = (item: AgendaLine) =>
  item.type === "occurrence"
    ? `/sheet/planning/occurrences/${item.refId}?date=${item.date}`
    : agendaHref(item)!;

export function useAgendaItems(today: string) {
  const words = useAgendaWords(today, (value) => (
    <Money key="amount" inline value={value} />
  ));
  /** `notes` off where only the names and the amounts matter. */
  return (item: AgendaLine, notes = true): TimelineItem => {
    const mark = words.badge(item);
    const text = notes ? words.note(item) : undefined;
    return {
      key: agendaKey(item),
      date: item.effectiveDate,
      state: words.state(item),
      href: occurrenceHref(item),
      lead: item.institutionId && (
        <InstitutionMark institutionId={item.institutionId} size={20} />
      ),
      title: words.title(item),
      note: (mark || text) && (
        <View style={{ gap: 3 }}>
          {mark && <Badge tone={mark.tone}>{mark.text}</Badge>}
          {text && (
            <Text
              size="small"
              tone="muted-foreground"
              // The day it closes comes last, and is never cut.
              numberOfLines={item.closes ? undefined : 2}
            >
              {text}
            </Text>
          )}
        </View>
      ),
      value:
        item.type === "invoice-closing" ||
        item.type === "goal-deadline" ||
        item.amount === null ? undefined : (
          <AgendaAmount item={item} />
        ),
    };
  };
}

/** "Entram R$ 7.860,00 e saem R$ 9.230,98", or only the side that exists. */
export function Flow({ totals }: { totals: { in: string; out: string } }) {
  const t = useTranslations("Plans");
  const key = flowKey(totals);
  return (
    key && (
      <Text size="small" tone="muted-foreground">
        {t.rich(key, {
          in: () => <Money key="in" inline value={totals.in} />,
          out: () => <Money key="out" inline value={totals.out} />,
        })}
      </Text>
    )
  );
}
