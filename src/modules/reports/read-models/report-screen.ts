import type { budgetsPage } from "@/modules/planning/read-models/pages";
import type { ReportDocument } from "../domain/state";

/** Totals the screen shows before the person opens the others. */
export const headlineTotals = 3;

/** Limits and cards have a screen of their own; the saved version, the PDF and the CSV keep them. */
const elsewhere = ["budgets", "bases"];

/**
 * The period summary as the live screen shows it: limits and cards become the way to their screens.
 * Those screens show one month, so `month` is the last one of the period, and the value is that of
 * the month alone. The other report types are about one subject and stay whole.
 */
export function reportScreen(document: ReportDocument) {
  if (document.type !== "summary")
    return { document, limits: null, cards: null };
  const month = document.to.slice(0, 7);
  const has = (key: string) =>
    document.sections.some((section) => section.key === key);
  const bases = document.sections.find(({ key }) => key === "bases");
  const row = bases?.rows.find((cells) => cells[0]?.value === month);
  return {
    document: {
      ...document,
      sections: document.sections.filter(({ key }) => !elsewhere.includes(key)),
    },
    limits: has("budgets") ? { month } : null,
    cards:
      bases && row
        ? {
            month,
            invoices: row[bases.columns.indexOf("commitments")]?.value ?? null,
          }
        : null,
  };
}

/**
 * The answer of the limits screen in one line: the overall limit or, without one, how many limits
 * need attention, because the sum of the categories would be another number.
 */
export function limitsAnswer(
  view: Pick<ReturnType<typeof budgetsPage>, "items" | "alerts">,
) {
  if (view.items.length === 0) return null;
  const overall = view.items.find(({ budget }) => budget.categoryId === null);
  if (!overall)
    return { overall: null, over: view.alerts.over, alert: view.alerts.alert };
  const { available, cap, exceeded } = overall.result;
  return { overall: { available, cap, exceeded } };
}
export type LimitsAnswer = NonNullable<ReturnType<typeof limitsAnswer>>;
