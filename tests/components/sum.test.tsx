import { expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { Sum } from "@/components/financial/sum";
import { renderUi } from "./render";

it("reads each line with its operation, down to the total", () => {
  renderUi(
    <Sum
      lines={[
        { key: "a", label: "Contas", value: "R$ 10,00", href: "/app/accounts" },
        { key: "b", sign: "plus", label: "Investimentos", value: "R$ 5,00" },
        { key: "c", sign: "minus", label: "Dívidas", value: "R$ 3,00" },
      ]}
      total={{ label: "Patrimônio", value: "R$ 12,00" }}
    />,
  );
  // The sign is spoken as a word: "−" alone is skipped by some screen readers.
  expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual([
    expect.stringMatching(/^Contas/u),
    expect.stringMatching(/mais.*Investimentos/iu),
    expect.stringMatching(/menos.*Dívidas/iu),
    expect.stringMatching(/igual.*Patrimônio/iu),
  ]);
  expect(screen.getAllByRole("definition").at(-1)).toHaveTextContent(
    "R$ 12,00",
  );
  expect(screen.getAllByRole("link")).toHaveLength(1);
});
