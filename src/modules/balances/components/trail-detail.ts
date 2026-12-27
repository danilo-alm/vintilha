import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { TrailDetail } from "@/components/financial/trail-chart";
import { todayInBrazil } from "@/lib/brazil-date";
import { formatMoney } from "@/lib/format-money";
import { useDayMonth } from "@/lib/use-day-month";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import type { TrailEvent, TrailStep } from "../read-models/trail";

/** Events written one by one; the others are only counted. */
const listed = 4;

/** What a point of the trail says when one looks at it: the day, the balance and what moved it. */
export function useTrailDetail() {
  const t = useTranslations("Trail");
  const locale = useLocale();
  const format = useFormatter();
  const day = useDayMonth();
  const invoice = useInvoiceTitle();
  const nameOf = (event: TrailEvent) =>
    event.kind === "invoice"
      ? invoice(event.institutionId)
      : event.name || t(event.kind);
  return (
    step: Pick<TrailStep, "date" | "value" | "kind" | "events">,
    currency = "BRL",
  ): TrailDetail => {
    const money = (value: string) => formatMoney(value, locale, currency);
    // What goals keep has no date, and after it only what is free is left.
    const free =
      step.kind === "end" ||
      step.events.some((event) => event.kind === "reserved");
    const date = day(step.date);
    const title = free
      ? t("until", { date })
      : step.date === todayInBrazil()
        ? t("today", { date })
        : date;
    const label = t(
      free
        ? "free"
        : step.kind === "today"
          ? "balanceNow"
          : step.kind === "past"
            ? "balance"
            : "balancePlanned",
    );
    const value = money(step.value);
    const events = step.events.slice(0, listed).map((event) => ({
      name: nameOf(event),
      value: `${event.amount.startsWith("-") ? "" : "+"}${money(event.amount)}`,
    }));
    const rest = step.events.length - events.length;
    const more = rest > 0 ? t("more", { count: rest }) : undefined;
    const parts = [
      ...events.map((event) => t("event", event)),
      ...(more ? [more] : []),
    ];
    return {
      title,
      label,
      value,
      events,
      more,
      text: parts.length
        ? t("spokenEvents", {
            title,
            label,
            value,
            events: format.list(parts, { type: "unit" }),
          })
        : t("spoken", { title, label, value }),
    };
  };
}

/** A reading taken on a date, such as a rate, that nothing else explains. */
export function useReadingDetail() {
  const t = useTranslations("Trail");
  return (title: string, label: string, value: string): TrailDetail => ({
    title,
    label,
    value,
    text: t("spoken", { title, label, value }),
  });
}
