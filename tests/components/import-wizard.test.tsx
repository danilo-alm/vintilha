import { expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ImportWizard } from "@/modules/imports/components/import-wizard";
import type { RememberedLayout } from "@/modules/imports/read-models/imports";
import pt from "@/messages/pt-BR.json";
import { renderUi } from "./render";

const t = pt.Imports;
const content =
  "Extrato sintético\nData;Data valor;Texto;Detalhe;Valor\n01/10/2026;03/10/2026;A;Padaria;-45,90\n";
const layout: RememberedLayout = {
  target: { type: "account", id: "conta-1" },
  options: {
    delimiter: ";",
    hasHeader: true,
    skipRows: 0,
    dateFormat: "dd/mm/yyyy",
    decimalSeparator: ",",
    invertSign: false,
    layout: {
      header: ["data", "data valor", "texto", "detalhe", "valor"],
      width: 5,
    },
    mapping: { date: 1, description: 2, amount: 4 },
  },
};

async function openColumns(layouts: RememberedLayout[], hidden = false) {
  const view = renderUi(
    <ImportWizard
      accounts={[
        { id: "conta-1", label: "Conta sintética", hint: "", currency: "BRL" },
      ]}
      cards={[]}
      brokers={[]}
      layouts={layouts}
      initial={{ kind: "account", ids: {}, cycle: null }}
    />,
    { locale: "pt-BR", hidden },
  );
  fireEvent.click(await screen.findByRole("button", { name: t.next }));
  const input = view.container.querySelector('input[type="file"]')!;
  const file = new File([content], "extrato.csv", { type: "text/csv" });
  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() =>
    expect(screen.getByRole("button", { name: t.next })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: t.next }));
  await screen.findByRole("heading", { name: t.stepTitle_mapping });
}

it("starts from the columns of the last import to the same account", async () => {
  await openColumns([layout]);
  expect(screen.getByText(t.reusedLayout_account)).toBeInTheDocument();
  expect(
    screen.getByRole("combobox", { name: t.field_date }),
  ).toHaveTextContent("Data valor");
  expect(
    screen.getByRole("combobox", { name: t.field_description }),
  ).toHaveTextContent("Texto");
});

it("shows the header it found below other rows and says what stays out", async () => {
  await openColumns([]);
  expect(screen.queryByText(t.reusedLayout_account)).toBeNull();
  expect(screen.getByRole("combobox", { name: t.headerRow })).toHaveTextContent(
    "Linha 2: Data, Data valor",
  );
  expect(
    screen.getByText(/1 linha acima da tabela fica de fora/u),
  ).toBeInTheDocument();
});

it("does not repeat the text above the table while values are hidden", async () => {
  await openColumns([], true);
  expect(screen.getByRole("combobox", { name: t.headerRow })).toHaveTextContent(
    /^Linha 2$/u,
  );
});
