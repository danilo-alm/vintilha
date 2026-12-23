import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import type { ReportDocument } from "@/modules/reports/application/reports";
import { ReportDocumentView } from "@/modules/reports/components/report-document";
import { renderUi } from "./render";

const money = (value: string) => ({ kind: "money" as const, value });
const document: ReportDocument = {
  type: "budgets",
  from: "2026-10-01",
  to: "2026-10-31",
  currency: "BRL",
  basis: "budget",
  accountNames: [],
  generatedAt: "2026-11-01T12:00:00Z",
  limitations: [],
  sections: [
    {
      key: "budgets",
      columns: ["budget", "limit", "realized", "committed", "available"],
      rows: [
        [
          { kind: "text", value: "Assinaturas" },
          ...["15.00", "649.00", "0.00", "-634.00"].map(money),
        ],
        [
          { kind: "text", value: "Lazer" },
          ...["15.00", "5.00", "0.00", "10.00"].map(money),
        ],
      ],
    },
  ],
};

it("says how far past its limit a budget is, without a negative amount left", () => {
  renderUi(<ReportDocumentView document={document} />);
  const cells = (name: RegExp) =>
    within(screen.getByRole("row", { name })).getAllByRole("cell");
  expect(cells(/Assinaturas/u).at(-1)).toHaveTextContent(
    /^R\$\s634,00 acima$/u,
  );
  expect(cells(/Lazer/u).at(-1)).toHaveTextContent(/^R\$\s10,00$/u);
});

it("says which period the comparison column is about", () => {
  renderUi(
    <ReportDocumentView
      document={{
        ...document,
        type: "summary",
        basis: "cash",
        sections: [
          {
            key: "totals",
            columns: ["metric", "amount", "previousAmount"],
            rows: [
              [
                { kind: "text", value: "income" },
                ...["10.00", "9.00"].map(money),
              ],
            ],
          },
        ],
      }}
    />,
  );
  expect(
    screen.getByRole("columnheader", { name: /Período anterior/u }),
  ).toHaveTextContent(/1\s?–\s?30 de set/u);
});

it("writes the card purchases under each category's expenses, and not as another column", () => {
  renderUi(
    <ReportDocumentView
      document={{
        ...document,
        type: "categories",
        basis: "cash",
        sections: [
          {
            key: "categories",
            columns: ["category", "amount", "onCards"],
            rows: [
              [
                { kind: "text", value: "Mercado" },
                ...["108.65", "1064.50"].map(money),
              ],
              [
                { kind: "text", value: "Moradia" },
                ...["900.00", "0.00"].map(money),
              ],
            ],
          },
        ],
      }}
    />,
  );
  expect(screen.getAllByRole("columnheader")).toHaveLength(2);
  expect(screen.getByRole("row", { name: /Mercado/u })).toHaveTextContent(
    /R\$\s108,65\+ R\$\s1\.064,50 no cartão$/u,
  );
  expect(screen.getByRole("row", { name: /Moradia/u })).not.toHaveTextContent(
    /cartão/u,
  );
});
