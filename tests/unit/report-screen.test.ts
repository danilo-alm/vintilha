import { expect, it } from "vitest";
import type { ReportDocument } from "@/modules/reports/domain/state";
import {
  limitsAnswer,
  reportScreen,
} from "@/modules/reports/read-models/report-screen";

const money = (value: string) => ({ kind: "money" as const, value });
const text = (value: string) => ({ kind: "text" as const, value });
const document: ReportDocument = {
  type: "summary",
  from: "2026-11-01",
  to: "2026-12-27",
  currency: "BRL",
  basis: "cash",
  accountNames: [],
  generatedAt: "2026-12-27T12:00:00Z",
  limitations: [],
  sections: [
    { key: "totals", columns: ["metric", "amount"], rows: [] },
    { key: "merchants", columns: ["merchant", "amount"], rows: [] },
    {
      key: "budgets",
      columns: ["budget", "limit"],
      rows: [[text("Mercado"), money("10.00")]],
    },
    {
      key: "bases",
      columns: ["month", "consumption", "commitments", "cashPaid"],
      rows: [
        [text("2026-11"), ...["1.00", "2.00", "3.00"].map(money)],
        [text("2026-12"), ...["4.00", "5179.38", "6.00"].map(money)],
      ],
    },
  ],
};

it("turns limits and cards into the way to the last month of the period", () => {
  const screen = reportScreen(document);
  expect(screen.document.sections.map(({ key }) => key)).toEqual([
    "totals",
    "merchants",
  ]);
  expect(screen.limits).toEqual({ month: "2026-12" });
  expect(screen.cards).toEqual({ month: "2026-12", invoices: "5179.38" });
  // What is saved and exported is not touched.
  expect(document.sections).toHaveLength(4);
});

it("offers neither when the period has none, as with an account selection", () => {
  const screen = reportScreen({
    ...document,
    sections: document.sections.slice(0, 2),
  });
  expect(screen).toMatchObject({ limits: null, cards: null });
});

it.each(["budgets", "card-bases"] as const)(
  "keeps the tables of the report about them: %s",
  (type) => {
    const only = { ...document, type };
    expect(reportScreen(only)).toEqual({
      document: only,
      limits: null,
      cards: null,
    });
  },
);

type View = Parameters<typeof limitsAnswer>[0];
const view = (items: object[], over = 0, alert = 0) =>
  ({ items, alerts: { over, alert } }) as unknown as View;
const item = (categoryId: string | null, available: string) => ({
  budget: { categoryId },
  result: { available, cap: "11500.00", exceeded: null },
});

it("answers with the overall limit, never with the sum of the categories", () => {
  expect(
    limitsAnswer(view([item("food", "119.30"), item(null, "4141.18")])),
  ).toEqual({
    overall: { available: "4141.18", cap: "11500.00", exceeded: null },
  });
  expect(limitsAnswer(view([item("food", "119.30")], 1, 2))).toEqual({
    overall: null,
    over: 1,
    alert: 2,
  });
  expect(limitsAnswer(view([]))).toBeNull();
});
