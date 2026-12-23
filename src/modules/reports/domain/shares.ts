import { shareOfLargest, sharesOf } from "@/modules/transactions/domain/shares";
import { Money } from "@/modules/transactions/domain/ledger";
import type { ReportSection } from "./state";

/** Sections that rank or compare amounts. A list of movements is a record, not a comparison. */
const compared: Partial<Record<string, readonly string[]>> = {
  totals: ["amount"],
  categories: ["amount"],
  merchants: ["amount"],
  months: ["income", "expense"],
  bases: ["consumption", "commitments", "cashPaid"],
  composition: ["amount"],
  evolution: ["amount"],
};

/**
 * Size of the bar under each compared amount, in percent of the largest one in the section, by row
 * and column; `null` where no bar belongs. It is the same scale for the whole section.
 */
export function sectionShares(section: ReportSection): (number | null)[][] {
  const columns = compared[section.key] ?? [];
  const barred = section.columns.map((column) => columns.includes(column));
  const scale = shareOfLargest(
    section.rows.flatMap((row) =>
      row.flatMap((cell, index) =>
        barred[index] && cell.kind === "money" && cell.value !== null
          ? [{ amount: cell.value }]
          : [],
      ),
    ),
  );
  return section.rows.map((row) =>
    row.map((cell, index) =>
      barred[index] && cell.kind === "money" && cell.value !== null
        ? scale(cell.value)
        : null,
    ),
  );
}

/**
 * A budget is compared with its own limit, never with the other budgets: the same proportion as in
 * Orçamentos, where the whole is what is left plus what was spent and what is expected, so that a
 * carry-over counts. Over the limit the parts fill the bar.
 */
export function budgetRowShares(section: ReportSection) {
  const at = (name: string) => section.columns.indexOf(name);
  return section.rows.map((row) => {
    const amount = (name: string) => {
      const cell = row[at(name)];
      return cell?.kind === "money" ? cell.value : null;
    };
    const realized = amount("realized");
    const committed = amount("committed");
    const available = amount("available");
    if (realized === null || committed === null || available === null)
      return null;
    return {
      ...sharesOf(
        { realized, committed },
        new Money(available).plus(realized).plus(committed).toFixed(2),
      ),
      over: new Money(available).lt(0),
      /** How far past the limit, without a sign; null within it. */
      exceeded: new Money(available).lt(0)
        ? new Money(available).abs().toFixed(2)
        : null,
    };
  });
}
