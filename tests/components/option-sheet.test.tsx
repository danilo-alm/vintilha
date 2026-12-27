import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { categoryOptions } from "@/modules/transactions/components/category-options";
import { renderUi } from "./render";

const label = (id: string, name: string, parentId: string | null = null) => ({
  id,
  name,
  parentId,
  icon: "tag" as const,
});
const labels = [
  label("shopping", "Compras"),
  label("electronics", "Eletrônicos", "shopping"),
  label("clothes", "Roupas", "shopping"),
  label("home", "Moradia"),
  label("rent", "Aluguel", "home"),
  label("health", "Saúde"),
  label("pharmacy", "Farmácia", "health"),
  label("transport", "Transporte"),
];
const options = [
  { value: "", label: "Sem categoria" },
  ...categoryOptions(labels),
];

function open(onValueChange = vi.fn(), onSubmit = vi.fn()) {
  renderUi(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Field id="c" label="Categoria" error="Escolha uma">
        <Select options={options} defaultValue="rent" {...{ onValueChange }} />
      </Field>
      <button type="submit">Salvar</button>
    </form>,
  );
  return { onValueChange, onSubmit, user: userEvent.setup() };
}
const trigger = () => screen.getByRole("combobox", { name: "Categoria" });
const search = () => screen.getByRole("combobox", { name: "Buscar categoria" });
const names = () =>
  screen.getAllByRole("option").map((item) => item.getAttribute("aria-label"));

describe("a Select with categories inside categories", () => {
  it("opens a sheet with every group before what is inside it", async () => {
    const { user } = open();
    await user.click(trigger());
    expect(
      screen.getByRole("dialog", { name: "Escolha a categoria" }),
    ).toBeVisible();
    expect(names()).toEqual([
      "Sem categoria",
      "Compras",
      "Compras / Eletrônicos",
      "Compras / Roupas",
      "Moradia",
      "Moradia / Aluguel",
      "Saúde",
      "Saúde / Farmácia",
      "Transporte",
    ]);
    expect(
      screen.getByRole("option", { name: "Moradia / Aluguel" }),
    ).toHaveAttribute("aria-selected", "true");
    // The error is of the field that opened it, not of the search.
    expect(search()).not.toHaveAttribute("aria-invalid");
  });
  it("finds without accents or capitals, by the category or by its group", async () => {
    const { user } = open();
    await user.click(trigger());
    await user.type(search(), "ELETRO");
    expect(names()).toEqual(["Compras / Eletrônicos"]);
    expect(
      within(screen.getByRole("option")).getByText("Compras"),
    ).toBeVisible();
    await user.clear(search());
    await user.type(search(), "saude");
    expect(names()).toEqual(["Saúde", "Saúde / Farmácia"]);
    await user.type(search(), "x");
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.getByText("Nenhuma opção com esse nome.")).toBeVisible();
  });
  it("chooses with the keyboard, without sending the form around it", async () => {
    const { user, onValueChange, onSubmit } = open();
    await user.click(trigger());
    await user.type(search(), "compras{ArrowDown}{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("clothes");
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger()).toHaveTextContent("Compras / Roupas");
    expect(trigger()).toHaveFocus();
  });
  it("keeps the choice when it closes without one", async () => {
    const { user, onValueChange } = open();
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onValueChange).not.toHaveBeenCalled();
    expect(trigger()).toHaveTextContent("Moradia / Aluguel");
  });
  it("stays a plain menu while the list is short", async () => {
    const user = userEvent.setup();
    renderUi(
      <Select aria-label="c" options={categoryOptions(labels.slice(0, 3))} />,
    );
    await user.click(screen.getByRole("combobox"));
    expect(await screen.findByRole("listbox")).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
