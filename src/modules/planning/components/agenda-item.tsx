"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import type { TimelineItem } from "@/components/financial/timeline";
import { Badge } from "@/components/ui/badge";
import { useDayMonth } from "@/lib/use-day-month";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { AgendaLine } from "../read-models/agenda";

const lowerFirst = (text: string) =>
  text.charAt(0).toLocaleLowerCase("pt-BR") + text.slice(1);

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
  const t = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const extras = useTranslations("OverviewExtras");
  const invoice = useInvoiceTitle();
  const day = useDayMonth();
  const format = useFormatter();
  const weekday = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      weekday: "long",
      timeZone: "UTC",
    });

  const title = (item: AgendaLine) => {
    if (item.type === "invoice-due") return invoice(item.institutionId);
    if (item.type === "invoice-closing") {
      const name = invoice(item.institutionId);
      return t("closes", { name, lower: lowerFirst(name) });
    }
    return item.title;
  };

  const note = (item: AgendaLine): ReactNode => {
    if (item.type === "invoice-closing")
      return t.rich("closingNote", {
        state: item.status,
        date: item.invoiceDue ? day(item.invoiceDue) : "",
        amount: () => <MoneyValue value={item.amount} />,
      });
    if (item.type === "goal-deadline")
      return item.amount === null
        ? t("goalDeadline")
        : t.rich("goalDeadlineLeft", {
            amount: () => <MoneyValue value={item.amount} />,
          });
    const estimated =
      item.status === "expected" && item.occurrence?.amountType === "estimated";
    if (item.movedBy) {
      const number = Number(item.date.slice(8));
      const moved =
        item.movedBy === "weekend"
          ? t(item.kind === "income" ? "movedIncome" : "movedWeekend", {
              day: number,
              weekday: weekday(item.date),
            })
          : t("movedHoliday", { day: number, holiday: item.movedBy });
      return estimated ? t("alsoEstimated", { note: moved }) : moved;
    }
    if (item.type === "invoice-due") return item.title;
    return estimated ? t("estimated") : (item.account ?? undefined);
  };

  const state = (item: AgendaLine) =>
    item.status === "overdue" ||
    (item.status === "expected" && item.effectiveDate < today)
      ? ("late" as const)
      : item.status === "realized"
        ? ("done" as const)
        : ("plan" as const);

  const badge = (item: AgendaLine) => {
    const now = state(item);
    if (now === "late")
      return <Badge tone="danger">{cards("status_overdue")}</Badge>;
    if (now === "done")
      return (
        <Badge tone="success">
          {t(item.kind === "income" ? "received" : "paid")}
        </Badge>
      );
    if (item.effectiveDate === today && item.type !== "invoice-closing")
      return <Badge tone="warning">{extras("dueToday")}</Badge>;
    return null;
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
    const words = notes ? note(item) : undefined;
    return {
      key: `${item.type}-${item.refId}-${item.date}`,
      date: item.effectiveDate,
      state: state(item),
      lead: lead(item) || undefined,
      title: title(item),
      note:
        mark || words ? (
          <>
            {mark && <span className="me-1.5 inline-block">{mark}</span>}
            {words}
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
