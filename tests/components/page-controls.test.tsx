import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AreaNav, AreaTabs } from "@/components/ui/area-nav";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { MultiSelect } from "@/components/ui/multi-select";
import { Toaster } from "@/components/ui/toaster";
import { dismissConfirmation, notify } from "@/lib/notify";
import { useGradualList } from "@/lib/use-gradual-list";
import { navigation, renderUi } from "./render";

beforeEach(() => navigation.reset());

describe("area", () => {
  it("marks the current page and links the others", () => {
    renderUi(
      <AreaNav
        label="Planejamento"
        items={[
          { href: "/a", label: "Resumo", current: false },
          { href: "/b", label: "Metas", current: true },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Planejamento" });
    expect(within(nav).getByRole("link", { name: "Metas" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(nav).getByRole("link", { name: "Resumo" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("moves between tabs with the arrows, Home and End", () => {
    function Tabs() {
      const [value, setValue] = useState<"a" | "b" | "c">("a");
      return (
        <>
          <AreaTabs
            label="Partes"
            panelId="painel"
            value={value}
            onValueChange={setValue}
            items={(["a", "b", "c"] as const).map((item) => ({
              value: item,
              id: `tab-${item}`,
              label: item,
            }))}
          />
          <div id="painel" role="tabpanel" />
        </>
      );
    }
    renderUi(<Tabs />);
    const press = (key: string) =>
      fireEvent.keyDown(document.activeElement!, { key });
    screen.getByRole("tab", { name: "a" }).focus();
    press("ArrowLeft");
    expect(screen.getByRole("tab", { name: "c" })).toHaveFocus();
    press("ArrowRight");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("a");
    press("End");
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("c");
    press("Home");
    expect(screen.getByRole("tab", { name: "a" })).toHaveFocus();
  });

  it("opens the neighbour when the page slides, except over an unsaved form", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    renderUi(
      <main>
        <AreaNav
          label="Planejamento"
          items={[
            { href: "/a", label: "Resumo", current: true },
            { href: "/b", label: "Metas", current: false },
          ]}
        />
        <p>Conteúdo</p>
        <form>
          <input aria-label="Nome" />
        </form>
      </main>,
    );
    const slide = (to: number) => {
      const page = screen.getByText("Conteúdo");
      const at = (clientX: number) => ({
        touches: [{ identifier: 1, clientX, clientY: 300 }],
      });
      fireEvent.touchStart(page, at(300));
      fireEvent.touchMove(page, at(to + 40));
      fireEvent.touchMove(page, at(to));
      fireEvent.touchEnd(page, { touches: [] });
    };
    fireEvent.input(screen.getByLabelText("Nome"), {
      target: { value: "Novo" },
    });
    slide(60);
    expect(navigation.router.push).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByLabelText("Nome").closest("form")!);
    slide(60);
    expect(navigation.router.push).toHaveBeenCalledExactlyOnceWith("/b", {
      scroll: false,
    });
    vi.unstubAllGlobals();
  });
});

describe("period", () => {
  it("goes to a neighbour by the arrows and to any month by its name, keeping the other filters", async () => {
    const user = userEvent.setup();
    renderUi(
      <MonthSwitcher
        month="2026-11"
        basePath="/app"
        searchParams={{ month: "2026-11", accountIds: ["a", "b"] }}
        max="2026-12"
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Navegar por mês" });
    expect(
      within(nav).getByRole("link", { name: "Mês anterior: outubro de 2026" }),
    ).toHaveAttribute("href", "/app?accountIds=a&accountIds=b&month=2026-10");
    const name = within(nav).getByRole("button", { name: /novembro de 2026/ });
    expect(name).toHaveAccessibleDescription("Escolher outro mês ou ano");
    await user.click(name);
    const picker = screen.getByRole("dialog", {
      name: "Escolher outro mês ou ano",
    });
    await user.click(within(picker).getByRole("gridcell", { name: /^mar/i }));
    expect(navigation.router.push).toHaveBeenCalledWith(
      "/app?accountIds=a&accountIds=b&month=2026-03",
      { scroll: false },
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(name).toHaveFocus();
  });

  it("does not link past the last month", () => {
    renderUi(<MonthSwitcher month="2026-12" max="2026-12" />);
    expect(screen.queryByRole("link", { name: /Próximo mês/ })).toBeNull();
  });
});

describe("filter without a submit button", () => {
  it("applies once, on closing, and only when the choice changed", async () => {
    const user = userEvent.setup();
    const commit = vi.fn();
    renderUi(
      <MultiSelect
        label="Contas"
        placeholder="Todas as contas"
        compact={{ icon: null, short: "Todas" }}
        options={[
          { value: "a", label: "Conta A" },
          { value: "b", label: "Conta B" },
        ]}
        onCommit={commit}
      />,
    );
    const trigger = screen.getByRole("button", { name: /Contas/ });
    await user.click(trigger);
    await user.click(trigger);
    expect(commit).not.toHaveBeenCalled();
    await user.click(trigger);
    await user.click(
      await screen.findByRole("menuitemcheckbox", { name: "Conta B" }),
    );
    expect(commit).not.toHaveBeenCalled();
    await user.click(trigger);
    expect(commit).toHaveBeenCalledExactlyOnceWith(["b"]);
  });
});

describe("confirmations", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    dismissConfirmation();
    vi.useRealTimers();
  });

  it("announces in a region that was already there, and leaves by itself", () => {
    renderUi(<Toaster />);
    const region = screen.getByRole("status");
    expect(region).toBeEmptyDOMElement();
    act(() => notify("Conta salva"));
    expect(screen.getByRole("status")).toBe(region);
    expect(region).toHaveTextContent("Conta salva");
    act(() => vi.advanceTimersByTime(6000));
    expect(region).toBeEmptyDOMElement();
  });

  it("waits while the person is on it, and closes by its button", () => {
    renderUi(<Toaster />);
    act(() => notify("Conta salva"));
    const close = screen.getByRole("button", { name: "Fechar aviso" });
    act(() => close.focus());
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("status")).toHaveTextContent("Conta salva");
    fireEvent.click(close);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("undoes once, and says so when undoing fails", async () => {
    renderUi(<Toaster />);
    const run = vi.fn().mockResolvedValue(false);
    act(() => notify("Conta arquivada.", { label: "Desfazer", run }));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Desfazer" })),
    );
    expect(run).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Não foi possível desfazer.",
    );
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });
});

describe("gradual list", () => {
  function List({ name }: { name?: string }) {
    const items = Array.from({ length: 70 }, (_, index) => index);
    const { shown, left, show } = useGradualList(items, name);
    return (
      <>
        <output>{shown.length}</output>
        {left > 0 && <button onClick={show}>{`Mais ${left}`}</button>}
      </>
    );
  }
  it("opens in steps and comes back with what was open", () => {
    const first = renderUi(<List name="recorte" />);
    expect(screen.getByRole("status")).toHaveTextContent("30");
    fireEvent.click(screen.getByRole("button", { name: "Mais 40" }));
    expect(screen.getByRole("status")).toHaveTextContent("60");
    first.unmount();
    const again = renderUi(<List name="recorte" />);
    expect(screen.getByRole("status")).toHaveTextContent("60");
    fireEvent.click(screen.getByRole("button", { name: "Mais 10" }));
    expect(screen.getByRole("status")).toHaveTextContent("70");
    expect(screen.queryByRole("button")).toBeNull();
    again.unmount();
    renderUi(<List name="outro" />);
    expect(screen.getByRole("status")).toHaveTextContent("30");
  });
  it("shows everything without a name", () => {
    renderUi(<List />);
    expect(screen.getByRole("status")).toHaveTextContent("70");
  });
});
