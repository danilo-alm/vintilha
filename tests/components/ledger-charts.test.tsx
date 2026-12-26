import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LedgerCharts } from "@/modules/transactions/components/ledger-charts";
import { MonthlyChart } from "@/modules/overview/components/overview-charts";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { renderUi } from "./render";

const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const uncategorized = {
  categoryId: null,
  name: null,
  amount: "900.00",
  entryIds: ["a"],
};
const market = {
  categoryId: category,
  name: "Mercado sintético",
  amount: "100.00",
  entryIds: ["b"],
};
const data = (categories = [uncategorized, market]) => ({
  monthly: [
    {
      month: "2026-11",
      income: "0.00",
      expense: "1000.00",
      incomeIds: [],
      expenseIds: ["a", "b"],
    },
  ],
  categories,
});
const hide = { name: "Ocultar sem categoria" };

it("keeps the exact values and their links for assistive technology, without a button for them", () => {
  const { container } = renderUi(
    <LedgerCharts data={data()} filters={{ q: "loja" }} />,
    { locale: "pt-BR" },
  );
  expect(container.querySelector("details")).toBeNull();
  const table = screen.getByRole("table", { name: "Despesas por categoria" });
  expect(table.closest(".sr-only")).not.toBeNull();
  expect(table).toHaveTextContent(/900,00/u);
  expect(
    within(table).getByRole("link", {
      name: "Consultar despesas de Mercado sintético",
    }),
  ).toHaveAttribute(
    "href",
    `/app/transactions?q=loja&kind=expense&status=posted&categoryId=${category}`,
  );
  expect(
    within(table).getByRole("link", { name: /Sem categoria/u }),
  ).toHaveAttribute(
    "href",
    expect.stringContaining(`categoryId=${uncategorizedCategory}`),
  );
});

it("hides what has no category and brings it back", async () => {
  renderUi(<LedgerCharts data={data()} filters={{}} />, { locale: "pt-BR" });
  const table = screen.getByRole("table", { name: "Despesas por categoria" });
  const toggle = screen.getByRole("button", hide);
  expect(toggle).toHaveAttribute("aria-pressed", "false");
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-pressed", "true");
  expect(table).not.toHaveTextContent("Sem categoria");
  expect(table).toHaveTextContent("Mercado sintético");
  await userEvent.click(toggle);
  expect(table).toHaveTextContent("Sem categoria");
});

it("says why the chart is empty when everything is hidden", async () => {
  renderUi(<LedgerCharts data={data([uncategorized])} filters={{}} />, {
    locale: "pt-BR",
  });
  await userEvent.click(screen.getByRole("button", hide));
  expect(screen.getByText("Só há despesas sem categoria")).toBeVisible();
  expect(screen.getByRole("button", hide)).toBeVisible();
});

it("offers the control only when there is something to hide, and never in private mode", () => {
  const view = renderUi(<LedgerCharts data={data([market])} filters={{}} />, {
    locale: "pt-BR",
  });
  expect(screen.queryByRole("button", hide)).toBeNull();
  view.unmount();
  renderUi(<LedgerCharts data={data()} filters={{}} />, {
    locale: "pt-BR",
    hidden: true,
  });
  expect(screen.queryByRole("button", hide)).toBeNull();
  expect(document.body.textContent).not.toMatch(/900,00/u);
});

it("does the same on the monthly chart of the home", () => {
  const { container } = renderUi(
    <MonthlyChart
      points={[
        {
          month: "2026-11",
          href: "/app/transactions?from=2026-11-01",
          income: "0.00",
          expense: "1000.00",
          incomeHref: null,
          expenseHref: "/app/transactions?kind=expense",
        },
      ]}
    />,
    { locale: "pt-BR" },
  );
  expect(container.querySelector("details")).toBeNull();
  expect(screen.getByRole("table")).toHaveTextContent(/1\.000,00/u);
});
