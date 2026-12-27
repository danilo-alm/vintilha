import { describe, expect, it } from "vitest";
import {
  agendaSections,
  agendaTotals,
  joinClosings,
  type AgendaLine,
} from "@/modules/planning/read-models/agenda";

const today = "2026-12-27";
const invoice = (
  type: "invoice-due" | "invoice-closing",
  date: string,
  cycle: string,
  more: Partial<AgendaLine> = {},
) =>
  ({
    type,
    refId: "card-a",
    title: "Cartão sintético",
    date,
    effectiveDate: date,
    kind: type === "invoice-due" ? "expense" : null,
    amount: "42.10",
    status: "open",
    invoice: { cycle },
    ...more,
  }) as AgendaLine;
const sectionsOf = (...items: AgendaLine[]) =>
  agendaSections(items, { to: "2027-02-25", eve: "2027-01-03" });
const lines = (sections: ReturnType<typeof sectionsOf>) =>
  sections.flatMap(({ items }) =>
    items.map(({ type, date, closes }) => [type, date, closes ?? null]),
  );

describe("the closing of an invoice in the list of the agenda", () => {
  it("goes to the line where the same invoice is due, even in another section", () => {
    const sections = sectionsOf(
      invoice("invoice-due", "2026-12-28", "2026-12", { refId: "card-b" }),
      invoice("invoice-closing", "2026-12-28", "2027-01"),
      invoice("invoice-due", "2027-01-08", "2027-01"),
      invoice("invoice-closing", "2027-01-28", "2027-02", { status: "future" }),
      invoice("invoice-due", "2027-02-08", "2027-02", { status: "future" }),
    );
    const joined = joinClosings(sections, today);
    expect(lines(joined)).toEqual([
      ["invoice-due", "2026-12-28", null],
      ["invoice-due", "2027-01-08", { date: "2026-12-28", state: "open" }],
      ["invoice-due", "2027-02-08", { date: "2027-01-28", state: "future" }],
    ]);
    // What comes in and goes out is the same before and after.
    expect(joined.map(({ in: income, out }) => [income, out])).toEqual(
      joined.map(({ items }) => {
        const totals = agendaTotals(items);
        return [totals.in, totals.out];
      }),
    );
    expect(joined.map(({ out }) => out)).toEqual(
      sections.map(({ out }) => out),
    );
    // The model that the home and the app also read stays as it was.
    expect(sections[0]!.items).toHaveLength(2);
    expect(sections[1]!.items[0]!.closes).toBeUndefined();
  });

  it("keeps its own line when the invoice is not in the list", () => {
    const sections = sectionsOf(
      invoice("invoice-closing", "2027-01-15", "2027-01"),
      // Another card and another invoice of the same card are not it.
      invoice("invoice-due", "2027-01-20", "2027-01", { refId: "card-b" }),
      invoice("invoice-due", "2027-01-20", "2026-12"),
      invoice("invoice-closing", "2027-02-15", "2027-02", { invoice: null }),
    );
    expect(lines(joinClosings(sections, today))).toEqual(lines(sections));
  });

  it("says that it already closed, and leaves no section empty", () => {
    const joined = joinClosings(
      sectionsOf(
        invoice("invoice-closing", "2026-12-20", "2027-01"),
        invoice("invoice-due", "2027-01-08", "2027-01"),
      ),
      today,
    );
    expect(joined.map(({ key }) => key)).toEqual(["2027-01"]);
    expect(joined[0]!.items[0]!.closes).toEqual({
      date: "2026-12-20",
      state: "past",
    });
  });
});
