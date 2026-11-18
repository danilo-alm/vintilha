import { daysInMonth } from "@/modules/cards/domain/card";
import { Money } from "@/modules/transactions/domain/ledger";
import type { ReportVersion } from "../domain/state";

/** How far the period's result moved after it was closed: current minus the closed result. */
export function closingDrift(closing: {
  currentResult: string;
  totals: { result: string };
}) {
  return new Money(closing.currentResult)
    .minus(closing.totals.result)
    .toFixed(2);
}

/** First and last day of a month cycle (`YYYY-MM`). */
export function monthRange(cycle: string) {
  return {
    from: `${cycle}-01`,
    to: `${cycle}-${String(daysInMonth(cycle)).padStart(2, "0")}`,
  };
}

/**
 * A closing with the period's result now. Records changed after the closing show as a
 * difference and never overwrite it; `totals` is the period's ledger query totals now.
 */
export function closingView<C extends { totals: { result: string } }>(
  closing: C,
  totals: { result: string } | null | undefined,
) {
  const currentResult = totals?.result ?? "0.00";
  return {
    ...closing,
    changedSince: currentResult !== closing.totals.result,
    currentResult,
  };
}

/** Rows of each report section kept on screen; the total count is always given. */
export const shownReportRows = 200;

/** One report version as the detail screen shows it, with the closing it belongs to. */
export function reportDetailPage(
  version: ReportVersion,
  closing:
    | {
        status: "closed" | "reopened";
        changedSince: boolean;
        currentResult: string;
        totals: { result: string };
      }
    | undefined,
) {
  return {
    version: {
      id: version.id,
      type: version.type,
      number: version.number,
      origin: version.origin,
      document: {
        type: version.document.type,
        from: version.document.from,
        to: version.document.to,
        currency: version.document.currency,
        basis: version.document.basis,
        accountNames: version.document.accountNames,
        generatedAt: version.document.generatedAt,
        limitations: version.document.limitations,
        sections: version.document.sections.map((section) => ({
          key: section.key,
          columns: section.columns,
          rows: section.rows.slice(0, shownReportRows),
        })),
      },
    },
    totalRows: Object.fromEntries(
      version.document.sections.map((section) => [
        section.key,
        section.rows.length,
      ]),
    ),
    closing: closing && {
      status: closing.status,
      changedSince: closing.changedSince,
      currentResult: closing.currentResult,
      totals: { result: closing.totals.result },
    },
  };
}
