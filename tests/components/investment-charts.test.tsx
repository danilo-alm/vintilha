import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  AllocationChart,
  NetWorthChart,
  PortfolioEvolutionChart,
} from "@/modules/investments/components/investment-charts";
import { renderUi } from "./render";

const date = "2026-11-06";
const charts = (
  <>
    <PortfolioEvolutionChart
      points={[{ date, value: "150.00", partial: false }]}
    />
    <AllocationChart
      items={[{ assetClass: "stock", value: "150.00" }]}
      total="150.00"
      excluded={0}
    />
    <NetWorthChart
      points={[
        {
          date,
          cash: "0.00",
          investments: "150.00",
          otherAssets: "0.00",
          liabilities: "0.00",
          total: "150.00",
          limitations: [],
        },
      ]}
    />
  </>
);

describe("investment chart values", () => {
  it("keeps the exact values accessible without a disclosure action", () => {
    renderUi(charts);
    for (const title of [
      "Evolução da carteira",
      "Alocação por classe",
      "Evolução do patrimônio",
    ]) {
      const chart = within(screen.getByRole("region", { name: title }));
      expect(chart.getByRole("table", { name: title })).toHaveTextContent(
        "150,00",
      );
      expect(
        chart.queryByText("Ver valores e registros"),
      ).not.toBeInTheDocument();
    }
  });

  it("hides exact values from assistive technology in privacy mode", () => {
    renderUi(charts, { hidden: true });
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText(/150,00/u)).not.toBeInTheDocument();
  });
});
