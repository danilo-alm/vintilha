"use client";

import { InstitutionMark } from "@/components/financial/institution-identity";
import type { TimelineItem } from "@/components/financial/timeline";
import { Badge } from "@/components/ui/badge";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { AgendaLine } from "../read-models/agenda";
import { agendaKey, useAgendaWords } from "./agenda-words";

/** What comes in is green with a plus; what goes out has a minus. */
export function AgendaAmount({
  item,
}: {
  item: Pick<AgendaLine, "amount" | "kind">;
}) {
  if (item.amount === null) return null;
  return (
    <span className={item.kind === "income" ? "text-success" : undefined}>
      {item.kind === "income" ? "+" : item.kind === "expense" ? "\u2212" : ""}
      <MoneyValue value={item.amount} />
    </span>
  );
}

/** How a date of the agenda is written: the same words in the list, the calendar and the home. */
export function useAgendaText(today: string) {
  const words = useAgendaWords(today, (value) => <MoneyValue value={value} />);
  const { title, note, state } = words;
  const badge = (item: AgendaLine) => {
    const mark = words.badge(item);
    return mark && <Badge tone={mark.tone}>{mark.text}</Badge>;
  };

  const lead = (item: AgendaLine) => {
    const bank = findInstitution(item.institutionId);
    return (
      bank && (
        <InstitutionMark
          size="xs"
          accent={bank.accent}
          secondaryAccent={bank.secondaryAccent}
          logo={bank.logo}
        />
      )
    );
  };

  /** The item as a line of dates; `notes` off where only the names and the amounts matter. */
  const line = (item: AgendaLine, notes = true): TimelineItem => {
    const mark = badge(item);
    const text = notes ? note(item) : undefined;
    return {
      key: agendaKey(item),
      date: item.effectiveDate,
      state: state(item),
      lead: lead(item) || undefined,
      title: title(item),
      note:
        mark || text ? (
          <>
            {mark && <span className="me-1.5 inline-block">{mark}</span>}
            {text}
          </>
        ) : undefined,
      value:
        item.type === "invoice-closing" ||
        item.type === "goal-deadline" ||
        item.amount === null ? undefined : (
          <AgendaAmount item={item} />
        ),
    };
  };
  return { title, note, badge, state, lead, line };
}
