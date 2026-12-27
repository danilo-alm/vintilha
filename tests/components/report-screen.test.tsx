import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportDocument } from "@/modules/reports/application/reports";
import { ReportDocumentView } from "@/modules/reports/components/report-document";
import { ReportShortcuts } from "@/modules/reports/components/report-shortcuts";
import { renderUi } from "./render";

const money = (value: string) => ({ kind: "money" as const, value });
const metrics = [
  "income",
  "spent",
  "left",
  "expense",
  "result",
  "transferIn",
  "transferOut",
  "cardPayment",
];
const summary = (names = metrics): ReportDocument => ({
  type: "summary",
  from: "2026-12-01",
  to: "2026-12-27",
  currency: "BRL",
  basis: "cash",
  accountNames: [],
  generatedAt: "2026-12-27T12:00:00Z",
  limitations: [],
  sections: [
    {
      key: "totals",
      columns: ["metric", "amount", "previousAmount"],
      rows: names.map((value, index) => [
        { kind: "text", value },
        money(`${index + 1}.00`),
        money("0.00"),
      ]),
    },
    {
      key: "merchants",
      columns: ["merchant", "count", "amount"],
      rows: [
        [
          { kind: "text", value: "Padaria Ipê" },
          { kind: "number", value: "4" },
          money("139.85"),
        ],
      ],
    },
  ],
});
const totals = () => within(screen.getByRole("table", { name: "Totais" }));

it("shows three totals and opens the other five in the same table", async () => {
  renderUi(<ReportDocumentView document={summary()} folded />);
  expect(totals().getAllByRole("rowheader")).toHaveLength(3);
  const more = screen.getByRole("button", { name: "Mais 5 totais" });
  expect(more).toHaveAttribute("aria-expanded", "false");
  more.focus();
  await userEvent.keyboard("{Enter}");
  expect(more).toHaveAttribute("aria-expanded", "true");
  expect(more).toHaveFocus();
  expect(totals().getAllByRole("rowheader")).toHaveLength(8);
  expect(
    totals().getByRole("row", { name: /Pagamentos de fatura/u }),
  ).toHaveTextContent(/R\$\s8,00/u);
  await userEvent.click(more);
  expect(totals().getAllByRole("rowheader")).toHaveLength(3);
});

it("counts what is left when an account selection has fewer totals", () => {
  renderUi(
    <ReportDocumentView
      document={summary(["income", "expense", "result", "transferIn"])}
      folded
    />,
  );
  expect(
    screen.getByRole("button", { name: "Mais 1 total" }),
  ).toBeInTheDocument();
});

it("shows every total of a saved version", () => {
  renderUi(<ReportDocumentView document={summary()} />);
  expect(totals().getAllByRole("rowheader")).toHaveLength(8);
  expect(screen.queryByRole("button", { name: /Mais/u })).toBeNull();
});

it("names the periods and the count once, without a label on each value", () => {
  renderUi(<ReportDocumentView document={summary()} folded />);
  expect(
    totals().getByRole("columnheader", { name: /^Valor/u }),
  ).toHaveTextContent(/1\s?–\s?27 de dez/u);
  for (const name of ["Totais", "Maiores estabelecimentos"])
    expect(screen.getByRole("table", { name })).not.toHaveClass(
      "data-table-stack",
    );
  expect(screen.getByRole("row", { name: /Padaria Ipê/u })).toHaveTextContent(
    /4 vezes/u,
  );
});

const limits = (overall: object) =>
  ({ month: "2026-12", answer: overall }) as Parameters<
    typeof ReportShortcuts
  >[0]["limits"];
const cards = { month: "2026-12", invoices: "5179.38" };

it("leads to limits and cards in the month of the value", () => {
  renderUi(
    <ReportShortcuts
      limits={limits({
        overall: { available: "4141.18", cap: "11500.00", exceeded: null },
      })}
      cards={cards}
    />,
  );
  const [first, second] = screen.getAllByRole("link");
  expect(first).toHaveAttribute("href", "/app/planning/budgets?month=2026-12");
  expect(first).toHaveTextContent(
    /^Limites de dezembro.*R\$\s4\.141,18 disponíveis de R\$\s11\.500,00$/u,
  );
  expect(second).toHaveAttribute("href", "/app/cards?month=2026-12");
  expect(second).toHaveTextContent(
    /^Cartões em dezembro.*R\$\s5\.179,38 em faturas$/u,
  );
});

it("says the state of the limits without an overall one, and how far past it", () => {
  const { unmount } = renderUi(
    <ReportShortcuts
      limits={limits({ overall: null, over: 1, alert: 2 })}
      cards={null}
    />,
  );
  expect(screen.getByRole("link")).toHaveTextContent(
    /1 acima do limite · 2 em atenção$/u,
  );
  unmount();
  renderUi(
    <ReportShortcuts
      limits={limits({
        overall: { available: "-19.17", cap: "180.00", exceeded: "19.17" },
      })}
      cards={null}
    />,
  );
  expect(screen.getByRole("link")).toHaveTextContent(/R\$\s19,17 .*180,00$/u);
  expect(screen.getByRole("link")).not.toHaveTextContent("-");
});

it("hides the amounts of the links in private mode", () => {
  renderUi(
    <ReportShortcuts
      limits={limits({
        overall: { available: "4141.18", cap: "11500.00", exceeded: null },
      })}
      cards={cards}
    />,
    { hidden: true },
  );
  for (const link of screen.getAllByRole("link"))
    expect(link).not.toHaveTextContent(/4\.141|11\.500|5\.179/u);
});
