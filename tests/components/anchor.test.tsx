import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { CascadeChart } from "@/components/financial/cascade-chart";
import { ShareBar } from "@/components/financial/share-bar";
import { LimitBar } from "@/modules/cards/components/limit-bar";
import {
  BudgetBar,
  BudgetParts,
} from "@/modules/planning/components/budget-bar";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { renderUi } from "./render";

const drawing = (
  <>
    <Anchor>
      <AnchorFigure
        label="Total sintético"
        value={<MoneyValue value="75.00" />}
        aside="em 10 de nov."
      >
        <ShareBar
          parts={[
            { key: "a", share: 80, fill: "1" },
            { key: "none", share: 0, fill: "2" },
            { key: "b", share: 20, fill: "2", planned: true },
          ]}
        />
        <Breakdown
          items={[
            {
              key: "a",
              label: "Parte",
              value: <MoneyValue value="100.00" />,
              href: "/app/accounts",
            },
            {
              key: "debt",
              label: "Dívida",
              value: <MoneyValue value="25.00" />,
              minus: true,
              minusLabel: "menos",
              fill: "expense",
            },
          ]}
        />
      </AnchorFigure>
    </Anchor>
    <CascadeChart
      zero={10}
      rows={[
        {
          key: "from",
          label: "Hoje",
          value: <MoneyValue value="40.00" />,
          start: 10,
          width: 60,
          fill: "1",
        },
      ]}
    />
    <LimitBar
      limit={{
        limit: "500.00",
        used: "100.00",
        available: "400.00",
        usedShare: 20,
        shares: { pending: 5, open: 5, future: 10 },
      }}
    />
    <BudgetBar
      name="Mercado"
      state="ok"
      cap="100.00"
      exceeded={null}
      percent={35}
      shares={{ realized: 25, committed: 10 }}
    />
  </>
);

describe("the night block and its bars", () => {
  it("names the figure, links each part and says what is taken away", () => {
    renderUi(drawing);
    const region = within(
      screen.getByRole("region", { name: "Total sintético" }),
    );
    expect(region.getByRole("heading")).toHaveTextContent("Total sintético");
    expect(region.getByRole("link", { name: "Parte" })).toHaveAttribute(
      "href",
      "/app/accounts",
    );
    expect(region.getAllByRole("definition").at(-1)).toHaveTextContent(
      /menos .*25,00/u,
    );
    // A part without size leaves no sliver behind.
    expect(document.querySelector('[data-part="none"]')).toBeNull();
    expect(document.querySelector('[data-part="b"]')).toHaveClass(
      "share-planned",
    );
    expect(screen.getByText(/Uso de Mercado|Mercado:/u)).toHaveTextContent(
      "35%",
    );
  });

  it("draws no proportion and writes no percentage while values are hidden", () => {
    renderUi(drawing, { hidden: true });
    expect(document.querySelectorAll("[data-share-bar]")).toHaveLength(3);
    expect(document.querySelectorAll("[data-part]")).toHaveLength(0);
    expect(document.querySelectorAll("[data-cascade]")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/\d%|\d,\d{2}/u);
  });

  it("writes what is expected only when something is expected", () => {
    const { unmount } = renderUi(
      <BudgetParts
        state="ok"
        result={{ realized: "10.00", committed: "0.00" }}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    unmount();
    renderUi(
      <BudgetParts
        state="alert"
        result={{ realized: "10.00", committed: "5.00" }}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });
});
