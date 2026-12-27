import type {
  TrailDetail,
  TrailMark,
} from "@/components/financial/trail-chart";
import { useDayMonth } from "@/lib/use-day-month";
import type { TrailStep } from "@/modules/balances/read-models/trail";

/** Marks of the time axis: the first day, round days, and the end. */
export function useTrailAxis() {
  const day = useDayMonth();
  /** `due` is a date worth reading on the axis, such as the first one to be paid. */
  return (from: string, to: string, due?: string) => {
    const at = (date: string) =>
      (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      Math.max(
        1,
        Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`),
      );
    const month = from.slice(0, 7);
    return [
      { x: 0, text: day(from) },
      ...[5, 10, 15, 20, 25]
        .map((number) => {
          const x = at(`${month}-${String(number).padStart(2, "0")}`);
          return {
            x,
            text: String(number),
            // On a phone the names of the two ends take a fifth of the axis each.
            wide: number % 10 !== 0 || x < 0.2 || x > 0.8,
          };
        })
        .filter(({ x }) => x > 0.12 && x < (due ? at(due) - 0.05 : 0.88)),
      ...(due && at(due) < 0.88
        ? [{ x: at(due), text: String(Number(due.slice(8))), wide: true }]
        : []),
      { x: 1, text: day(to) },
    ];
  };
}

/** Steps of the balance as marks of the drawing: today, what is expected and one income. */
export function trailMarks(
  steps: readonly TrailStep[],
  labels: {
    today?: { label: string; note?: string };
    income?: { date: string; label: string } | null;
    detail: (step: TrailStep) => TrailDetail;
  },
): TrailMark[] {
  const today = steps.find((step) => step.kind === "today");
  const income = labels.income;
  return steps.map((step) => ({
    x: step.at,
    value: step.value,
    detail: labels.detail(step),
    ...(step.kind === "today"
      ? { mark: "today" as const, ...labels.today }
      : step.kind === "expected"
        ? { mark: "plan" as const }
        : step.kind === "past" &&
            income &&
            step.date === income.date &&
            // Too close to today, the two names would run over each other.
            (!today || today.at - step.at > 0.25)
          ? { label: income.label }
          : {}),
  }));
}
