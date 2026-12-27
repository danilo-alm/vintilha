import { useLocale, useTranslations } from "next-intl";
import type { TrailMark } from "@/components/financial/trail-chart";
import { formatMoney } from "@/lib/format-money";
import { useDayMonth } from "@/lib/use-day-month";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import type { AheadStep } from "../read-models/agenda";

/** The first and the middle of each month, which is what a person looks for in the next months. */
export function useAheadAxis() {
  const day = useDayMonth();
  return (from: string, until: string) => {
    const start = Date.parse(`${from}T12:00:00Z`);
    const length = Date.parse(`${until}T12:00:00Z`) - start;
    const days = length / 86_400_000;
    // The middles fit in two months; past three, only the first of some of the months.
    const middles = days <= 62;
    const every = Math.ceil(days / 100);
    const months = [0, 1, 2, 3].map((shift) => {
      const date = new Date(Date.parse(`${from.slice(0, 7)}-01T12:00:00Z`));
      date.setUTCMonth(date.getUTCMonth() + shift * every);
      return date.toISOString().slice(0, 7);
    });
    const text = (date: string) =>
      day(date).replace(" de ", " ").replace(".", "");
    return [
      { x: 0, text: text(from) },
      ...months
        .flatMap((month) =>
          middles ? [`${month}-01`, `${month}-15`] : [`${month}-01`],
        )
        .map((date) => ({
          x: (Date.parse(`${date}T12:00:00Z`) - start) / length,
          date,
        }))
        .filter(({ x }) => x > 0.08 && x < 0.97)
        .map(({ x, date }) => ({ x, text: text(date), wide: x < 0.2 })),
    ];
  };
}

/** The balance ahead as marks of the drawing: today, each income, the lowest point and the rest. */
export function useAheadMarks() {
  const home = useTranslations("Home");
  const locale = useLocale();
  const detail = useTrailDetail();
  const money = (value: string) => formatMoney(value, locale, "BRL");
  return (steps: readonly AheadStep[]) =>
    steps.map((step): TrailMark => {
      const point = {
        x: step.at,
        value: step.value,
        detail: detail({
          ...step,
          kind: step.kind === "today" ? "today" : "expected",
        }),
      };
      if (step.kind === "today")
        return {
          ...point,
          mark: "today",
          label: home("today"),
          note: money(step.value),
          wide: "note",
        };
      if (step.kind === "income")
        return {
          ...point,
          mark: "plan",
          label:
            step.income && step.income.length <= 18
              ? step.income
              : home("income"),
          note: money(step.value),
          wide: "note",
        };
      if (step.kind === "low")
        return {
          ...point,
          mark: "plan",
          label: money(step.value),
          below: true,
          wide: "all",
        };
      return step.kind === "expected" ? { ...point, mark: "plan" } : point;
    });
}
