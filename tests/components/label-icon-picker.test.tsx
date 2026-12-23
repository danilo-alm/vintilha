import { expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { LabelEditor } from "@/modules/transactions/components/label-editor";
import { catalogIcons } from "@/components/icons/catalog";
import { renderUi, sentBody, jsonResponse, stubFetch } from "./render";

const open = () => {
  renderUi(
    <LabelEditor
      labels={[]}
      type="category"
      onClose={vi.fn()}
      onSaved={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Escolha um ícone:/u }));
  return within(screen.getByRole("dialog", { name: "Escolha um ícone" }));
};

it("finds an icon by search, names the category after it and saves its id", async () => {
  const fetch = stubFetch(jsonResponse({ id: "synthetic" }, 201));
  const picker = open();
  expect(picker.getByRole("region", { name: "Principais" })).toBeVisible();
  fireEvent.change(picker.getByRole("searchbox", { name: "Buscar ícones" }), {
    target: { value: "musculacao" },
  });
  expect(picker.getAllByRole("region")).toHaveLength(1);
  fireEvent.click(picker.getByRole("button", { name: "Academia" }));
  expect(screen.getByLabelText("Nome")).toHaveValue("Academia");
  await waitFor(() =>
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Salvar categoria" }));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(sentBody(fetch)).toMatchObject({ name: "Academia", icon: "dumbbell" });
  vi.unstubAllGlobals();
});

it("says when nothing is found", () => {
  const picker = open();
  fireEvent.change(picker.getByRole("searchbox"), {
    target: { value: "zzzz" },
  });
  expect(picker.getByRole("status")).toHaveTextContent(
    "Nenhum ícone encontrado",
  );
});

it("starts at the current icon, with one tab stop and arrows between icons", () => {
  const picker = open();
  const current = picker.getByRole("button", { name: "Outros" });
  expect(current).toHaveFocus();
  fireEvent.keyDown(current, { key: "ArrowLeft" });
  const before = picker.getByRole("button", { name: "Etiqueta" });
  expect(before).toHaveFocus();
  expect(before).toHaveAttribute("tabindex", "0");
  expect(current).toHaveAttribute("tabindex", "-1");
});

it("draws no two catalog icons alike", () => {
  const drawings = Object.values(catalogIcons).map((Icon) => {
    const { container } = renderUi(<Icon />);
    return container.querySelector("path")!.getAttribute("d");
  });
  expect(new Set(drawings).size).toBe(drawings.length);
});
