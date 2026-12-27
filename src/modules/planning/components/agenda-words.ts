import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import { addDays } from "../domain/calendar";
import type { AgendaLine, AgendaSection } from "../read-models/agenda";

// No "use client" and no drawing: the web and the app write the agenda with the same words.

const lowerFirst = (text: string) =>
  text.charAt(0).toLocaleLowerCase("pt-BR") + text.slice(1);
const upperFirst = (text: string) =>
  text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
const noon = (date: string) => new Date(`${date}T12:00:00Z`);

export const agendaKey = (item: AgendaLine) =>
  `${item.type}-${item.refId}-${item.date}`;

/** Where the item lives, when it is not something the agenda itself changes. */
export const agendaHref = (item: AgendaLine) =>
  item.type === "goal-deadline"
    ? "/app/planning/goals"
    : item.type === "occurrence"
      ? null
      : `/app/cards/${item.refId}`;

/** What a date of the agenda is called, why it moved and how it stands. */
export function useAgendaWords(
  today: string,
  /** How an amount is drawn inside a sentence. */
  amountOf: (value: string | null) => ReactNode,
) {
  const t = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const extras = useTranslations("OverviewExtras");
  const invoice = useInvoiceTitle();
  const day = useDayMonth();
  const format = useFormatter();
  const weekday = (date: string) =>
    format.dateTime(noon(date), { weekday: "long", timeZone: "UTC" });

  const title = (item: AgendaLine) => {
    if (item.type === "invoice-due") return invoice(item.institutionId);
    if (item.type === "invoice-closing") {
      const name = invoice(item.institutionId);
      return t("closes", { name, lower: lowerFirst(name) });
    }
    return item.title;
  };

  const reason = (item: AgendaLine): ReactNode => {
    if (item.type === "invoice-closing")
      return t.rich("closingNote", {
        state: item.status,
        date: item.invoiceDue ? day(item.invoiceDue) : "",
        amount: () => amountOf(item.amount),
      });
    if (item.type === "goal-deadline")
      return item.amount === null
        ? t("goalDeadline")
        : t.rich("goalDeadlineLeft", { amount: () => amountOf(item.amount) });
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

  const note = (item: AgendaLine): ReactNode => {
    const text = reason(item);
    return item.closes && typeof text === "string"
      ? t("withClosing", {
          note: text,
          state: item.closes.state,
          date: day(item.closes.date),
        })
      : text;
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
      return { tone: "danger" as const, text: cards("status_overdue") };
    if (now === "done")
      return {
        tone: "success" as const,
        text: t(item.kind === "income" ? "received" : "paid"),
      };
    if (item.effectiveDate === today && item.type !== "invoice-closing")
      return { tone: "warning" as const, text: extras("dueToday") };
    return null;
  };
  return { title, note, state, badge };
}

/** Titles of the pieces of the agenda and of one of its days. */
export function useAgendaTitles(today: string) {
  const p = useTranslations("Plans");
  const format = useFormatter();
  const monthName = useMonthName();
  const month = (value: string) => {
    // The agenda looks at the next months: the year only matters when it is far.
    const near =
      value <= addDays(today, 330).slice(0, 7) && value >= today.slice(0, 7);
    return upperFirst(monthName(value, near ? "bare" : "long"));
  };
  const section = (
    one: Pick<AgendaSection, "until" | "through" | "month" | "income">,
  ) =>
    one.until
      ? p("sectionUntil", {
          date: format.dateTime(noon(one.until), {
            day: "numeric",
            month: "long",
            timeZone: "UTC",
          }),
        })
      : one.through
        ? p("sectionThrough", {
            month: month(one.month),
            day: Number(one.through.slice(8)),
          })
        : p("sectionMonth", {
            month: month(one.month),
            salary: String(/^(sal[áa]rio|salary)\b/iu.test(one.income ?? "")),
          });
  /** "Sexta, 26 de dezembro". */
  const day = (value: string) =>
    upperFirst(
      format.dateTime(noon(value), {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "UTC",
      }),
    ).replace("-feira", "");
  return { section, day };
}

const zero = (value: string) => /^0+(\.0+)?$/.test(value);
/** The sentence for what enters and leaves, or only for the side that exists. */
export const flowKey = (totals: { in: string; out: string }) =>
  zero(totals.in)
    ? zero(totals.out)
      ? null
      : "flowOut"
    : zero(totals.out)
      ? "flowIn"
      : "flowBoth";
