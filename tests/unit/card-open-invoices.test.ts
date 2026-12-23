import { expect, it } from "vitest";
import { openInvoices } from "@/modules/cards/read-models/cards";

const invoice = (
  cycle: string,
  status: Parameters<typeof openInvoices>[0][number]["status"],
) => ({ cycle, status, due: `${cycle}-10` });

it("puts what has to be paid first, by due date, and leaves out paid and future invoices", () => {
  const { toPay, open } = openInvoices([
    invoice("2027-02", "future"),
    invoice("2027-01", "open"),
    invoice("2026-12", "closed"),
    invoice("2026-11", "overdue"),
    invoice("2026-10", "paid"),
  ]);
  expect(toPay.map(({ cycle }) => cycle)).toEqual(["2026-11", "2026-12"]);
  expect(open.map(({ cycle }) => cycle)).toEqual(["2027-01"]);
});
