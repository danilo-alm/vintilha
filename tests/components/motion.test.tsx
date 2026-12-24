import { useState, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Amount } from "@/components/financial/amount";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { PrivacyToggle } from "@/components/layout/app-shell";
import { MotionList } from "@/components/ui/motion-list";
import { PasswordInput } from "@/components/ui/password-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { Toaster } from "@/components/ui/toaster";
import { motion } from "@/design/tokens";
import {
  alreadyMoved,
  clearGhosts,
  crossfade,
  leaveBehind,
} from "@/lib/motion";
import { dismissConfirmation, notify } from "@/lib/notify";
import { Providers, renderUi } from "./render";

interface Played {
  element: Element;
  keyframes: Keyframe[];
  finish: () => Promise<void>;
}
let played: Played[];
let reduced: boolean;

/** jsdom has neither layout nor animations: each one is recorded and ends when the test says so. */
beforeEach(() => {
  played = [];
  reduced = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("reduced-motion"),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const running = new Map<Element, Animation[]>();
  const start = (element: Element, keyframes: Keyframe[]) => {
    let end = () => {};
    const animation = {
      effect: { target: element },
      onfinish: null as null | (() => void),
      oncancel: null as null | (() => void),
      finished: new Promise<void>((resolve) => (end = resolve)),
      cancel: vi.fn(),
    };
    running.set(element, [
      ...(running.get(element) ?? []),
      animation as unknown as Animation,
    ]);
    played.push({
      element,
      keyframes,
      finish: () =>
        act(async () => {
          running.delete(element);
          end();
          animation.onfinish?.();
          await animation.finished;
        }),
    });
    return animation;
  };
  Object.assign(Element.prototype, {
    animate(this: Element, keyframes: Keyframe[]) {
      return start(this, keyframes);
    },
    // A closing state is an animation of the stylesheet, which jsdom does not run.
    getAnimations(this: Element) {
      if (!reduced && this.getAttribute("data-state") === "closing")
        if (!running.has(this)) start(this, []);
      return running.get(this) ?? [];
    },
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const index = Array.from(this.parentElement?.children ?? []).indexOf(
        this,
      );
      const side = this.closest("li, label");
      const place = side
        ? Array.from(side.parentElement!.children).indexOf(side)
        : index;
      return new DOMRect(place * 100, place * 40, 80, 36);
    },
  );
});
afterEach(() => {
  dismissConfirmation();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});
globalThis.DOMRect ??= class {
  constructor(
    public x = 0,
    public y = 0,
    public width = 0,
    public height = 0,
  ) {}
  get left() {
    return this.x;
  }
  get top() {
    return this.y;
  }
} as unknown as typeof DOMRect;
/** `rerender` keeps the providers, so the components stay mounted. */
function show(ui: ReactElement) {
  const view = render(<Providers>{ui}</Providers>);
  return {
    ...view,
    rerender: (next: ReactElement) =>
      view.rerender(<Providers>{next}</Providers>),
  };
}
const closing = () => document.querySelector("[data-state=closing]");
const slide = () => document.querySelector("[data-slide]");

describe("confirmation", () => {
  it("rises, and goes away moving after it stopped being announced", async () => {
    renderUi(<Toaster />);
    act(() => notify("Conta salva"));
    expect(played.at(-1)!.keyframes[0]).toMatchObject({ opacity: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(closing()).toHaveTextContent("Conta salva");
    expect(closing()).toHaveAttribute("aria-hidden", "true");
    expect(closing()).toHaveAttribute("inert");
    expect(screen.queryByRole("button")).toBeNull();
    await played.at(-1)!.finish();
    expect(closing()).toBeNull();
  });

  it("lets one go while the other comes, announcing only the new one", async () => {
    renderUi(<Toaster />);
    act(() => notify("Conta salva"));
    act(() => notify("Conta arquivada"));
    expect(screen.getByRole("status")).toHaveTextContent(/^Conta arquivada$/u);
    expect(closing()).toHaveTextContent("Conta salva");
    await played.find(({ element }) => element === closing())!.finish();
    expect(closing()).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Conta arquivada");
  });

  it("comes and goes at once with reduced motion", async () => {
    reduced = true;
    renderUi(<Toaster />);
    act(() => notify("Conta salva"));
    await act(async () => dismissConfirmation());
    expect(played).toEqual([]);
    expect(closing()).toBeNull();
  });

  it("gives the focus back to where it was, on closing and on undoing", async () => {
    renderUi(
      <>
        <button>Arquivar</button>
        <Toaster />
      </>,
    );
    const origin = screen.getByRole("button", { name: "Arquivar" });
    for (const name of ["Fechar aviso", "Desfazer"]) {
      act(() =>
        notify("Conta arquivada", { label: "Desfazer", run: async () => true }),
      );
      act(() => origin.focus());
      const button = screen.getByRole("button", { name });
      act(() => button.focus());
      await act(async () => fireEvent.click(button));
      expect(origin).toHaveFocus();
    }
  });

  it("does not stay held by the one that was closed under the pointer", () => {
    vi.useFakeTimers();
    try {
      renderUi(<Toaster />);
      act(() => notify("Conta salva"));
      const close = screen.getByRole("button", { name: "Fechar aviso" });
      fireEvent.pointerEnter(document.querySelector("[data-toaster]")!);
      act(() => vi.advanceTimersByTime(60_000));
      expect(screen.getByRole("status")).toHaveTextContent("Conta salva");
      fireEvent.click(close);
      act(() => notify("Conta arquivada"));
      act(() => vi.advanceTimersByTime(6000));
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("selection of a set", () => {
  const items = (current: string) =>
    ["Todas", "Receitas", "Despesas"].map((label) => ({
      href: `?view=${label}`,
      label,
      current: label === current,
    }));
  const nav = (current: string, label = "Movimentos") => (
    <SegmentedNav label={label} items={items(current)} />
  );

  it("slides to the new page, and at rest leaves only the option's own look", async () => {
    const { rerender } = show(nav("Todas"));
    expect(slide()).toBeNull();
    await act(async () => rerender(nav("Despesas")));
    const [from, to] = played[0]!.keyframes;
    expect(from!.transform).toBe("translate(0px, 0px)");
    expect(to!.transform).toBe("translate(200px, 80px)");
    const selected = screen.getByRole("link", { name: "Despesas" });
    expect(selected).toHaveAttribute("aria-current", "page");
    expect(selected.style.boxShadow).toBe("none");
    expect(slide()).toHaveAttribute("aria-hidden", "true");
    await played[0]!.finish();
    expect(slide()).toBeNull();
    expect(selected).toHaveAttribute("style", "");
  });

  it("continues from where it was when the set comes back in another page", async () => {
    const first = renderUi(nav("Todas", "Outra"));
    first.unmount();
    renderUi(nav("Receitas", "Outra"));
    expect(played).toHaveLength(1);
    expect(played[0]!.keyframes[1]!.transform).toBe("translate(100px, 40px)");
  });

  it("slides between the options of a form", async () => {
    function Control() {
      const [value, setValue] = useState<"a" | "b">("a");
      return (
        <SegmentedControl
          name="kind"
          aria-label="Tipo"
          value={value}
          onValueChange={setValue}
          options={[
            { value: "a", label: "Despesa" },
            { value: "b", label: "Receita" },
          ]}
        />
      );
    }
    renderUi(<Control />);
    fireEvent.click(screen.getByRole("radio", { name: "Receita" }));
    await act(() => new Promise((done) => requestAnimationFrame(done)));
    expect(screen.getByRole("radio", { name: "Receita" })).toBeChecked();
    expect(slide()).not.toBeNull();
    await played[0]!.finish();
    expect(slide()).toBeNull();
  });

  it("changes at once with reduced motion", async () => {
    reduced = true;
    const { rerender } = show(nav("Todas", "Quieta"));
    await act(async () => rerender(nav("Receitas", "Quieta")));
    expect(played).toEqual([]);
    expect(screen.getByRole("link", { name: "Receitas" })).not.toHaveAttribute(
      "style",
    );
  });
});

describe("eye", () => {
  const strokes = () => document.querySelectorAll(".eye-stroke");
  function Value() {
    const { hidden } = useFinancialPrivacy();
    return <Amount value="R$ 10,00" hidden={hidden} hiddenLabel="Oculto" />;
  }

  it("keeps the same stroke, so that it draws itself and goes back", () => {
    renderUi(<PrivacyToggle />);
    const [first] = strokes();
    const toggle = screen.getByRole("button");
    fireEvent.click(toggle);
    expect(toggle.querySelector("[data-crossed]")).not.toBeNull();
    expect(strokes()[0]).toBe(first);
    fireEvent.click(toggle);
    expect(toggle.querySelector("[data-crossed]")).toBeNull();
    expect(strokes()[0]).toBe(first);
  });

  it("hides the values at once and only shows them again with movement", () => {
    vi.useFakeTimers();
    try {
      renderUi(
        <>
          <PrivacyToggle />
          <Value />
        </>,
      );
      const ghost = document.createElement("div");
      ghost.dataset.ghost = "";
      ghost.textContent = "R$ 99,00";
      document.body.append(ghost);
      const root = document.documentElement;
      const toggle = screen.getByRole("button");
      fireEvent.click(toggle);
      expect(document.body).not.toHaveTextContent(/R\$/u);
      expect(root).not.toHaveAttribute("data-revealing");
      fireEvent.click(toggle);
      expect(screen.getByText(/10,00/u)).toBeInTheDocument();
      expect(root).toHaveAttribute("data-revealing");
      fireEvent.click(toggle);
      expect(root).not.toHaveAttribute("data-revealing");
      fireEvent.click(toggle);
      act(() => vi.advanceTimersByTime(motion.durations.enter));
      expect(root).not.toHaveAttribute("data-revealing");
    } finally {
      vi.useRealTimers();
    }
  });

  it("is the same in a password", () => {
    renderUi(<PasswordInput aria-label="Senha" />);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(
      screen
        .getByRole("button", { name: "Ocultar senha" })
        .querySelector("[data-crossed]"),
    ).not.toBeNull();
  });
});

describe("content that changes", () => {
  const month = (value: string, order?: string[]) => (
    <section>
      <p>{value}</p>
      <SwitchMotion value={value} order={order} />
    </section>
  );
  it("comes from the side of the new month, never when the page opens", () => {
    const { rerender } = show(month("2026-11"));
    expect(played).toEqual([]);
    rerender(month("2026-12"));
    expect(played[0]!.element.tagName).toBe("SECTION");
    expect(played[0]!.keyframes[0]!.transform).toBe("translateX(16px)");
    rerender(month("2026-10"));
    expect(played[1]!.keyframes[0]!.transform).toBe("translateX(-16px)");
  });
  it("follows the order of the options", () => {
    const order = ["b", "a"];
    const { rerender } = show(month("b", order));
    rerender(month("a", order));
    expect(played[0]!.keyframes[0]!.transform).toBe("translateX(16px)");
  });
  it("does not enter again when the finger already brought it", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const { rerender } = show(month("2026-11"));
    alreadyMoved();
    rerender(month("2026-12"));
    expect(played).toEqual([]);
    now.mockReturnValue(5000);
    rerender(month("2026-10"));
    expect(played).toHaveLength(1);
  });
});

describe("list", () => {
  const list = (items: string[], of?: string) => (
    <MotionList of={of}>
      {items.map((item) => (
        <li key={item} id={item}>
          {item}
        </li>
      ))}
    </MotionList>
  );
  const names = () =>
    screen.queryAllByRole("listitem").map((item) => item.textContent);

  it("shows the one that leaves going, closes the space, and takes it back", async () => {
    const { rerender } = show(list(["a", "b", "c"]));
    rerender(list(["a", "c"]));
    expect(names()).toEqual(["a", "c"]);
    const ghost = document.querySelector("[data-ghost]")!;
    expect(ghost).toHaveTextContent("b");
    expect(ghost).not.toHaveAttribute("id");
    const moved = played.find(({ element }) => element.id === "c")!;
    expect(moved.keyframes[0]!.transform).toBe("translate(100px, 40px)");
    await played.find(({ element }) => element === ghost)!.finish();
    expect(document.querySelector("[data-ghost]")).toBeNull();
    played = [];
    rerender(list(["a", "b", "c"]));
    const back = played.find(({ element }) => element.id === "b")!;
    expect(back.keyframes[0]).toMatchObject({ opacity: 0 });
  });
  it("leaves another list, and reduced motion, alone", () => {
    const { rerender } = show(list(["a", "b", "c", "d", "e"]));
    rerender(list(["f"]));
    expect(played).toEqual([]);
    rerender(list(["f", "g"]));
    expect(played).not.toEqual([]);
    played = [];
    rerender(list(["g"], "outro filtro"));
    expect(played).toEqual([]);
    reduced = true;
    rerender(list([]));
    expect(document.querySelector("[data-ghost]")).toBeNull();
  });
  it("loses what is leaving when the values are hidden", () => {
    const { rerender } = show(list(["R$ 1,00", "R$ 2,00"]));
    rerender(list(["R$ 1,00"]));
    expect(document.querySelector("[data-ghost]")).not.toBeNull();
    clearGhosts();
    expect(document.querySelector("[data-ghost]")).toBeNull();
  });
});

describe("panel without an exit of its own", () => {
  const panel = () => {
    const element = document.createElement("div");
    element.innerHTML = '<input id="x" name="x">';
    document.body.append(element);
    return element;
  };
  it("leaves a copy that nobody reaches, only when it really left", async () => {
    const stays = panel();
    leaveBehind(stays);
    await Promise.resolve();
    expect(closing()).toBeNull();
    leaveBehind(stays);
    stays.remove();
    await Promise.resolve();
    expect(closing()).toHaveAttribute("inert");
    expect(closing()!.querySelector("input")).not.toHaveAttribute("name");
    await played.at(-1)!.finish();
    expect(closing()).toBeNull();
  });
  it("leaves nothing with reduced motion", async () => {
    reduced = true;
    const element = panel();
    leaveBehind(element);
    element.remove();
    await Promise.resolve();
    expect(closing()).toBeNull();
  });
});

describe("list of a field", () => {
  it("is seen closing, while focus is already back in the field", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 40,
      left: 0,
      width: 200,
      height: 120,
    } as DOMRect);
    HTMLElement.prototype.scrollIntoView ??= () => undefined;
    HTMLElement.prototype.hasPointerCapture ??= () => false;
    renderUi(
      <Select
        aria-label="Tipo"
        defaultValue="a"
        options={[
          { value: "a", label: "Corrente" },
          { value: "b", label: "Poupança" },
        ]}
      />,
    );
    const field = screen.getByRole("combobox", { name: "Tipo" });
    fireEvent.keyDown(field, { key: "Enter" });
    fireEvent.keyDown(await screen.findByRole("option", { name: "Poupança" }), {
      key: "Escape",
    });
    await act(async () => undefined);
    expect(screen.queryByRole("listbox")).toBeNull();
    const ghost = document.querySelector<HTMLElement>("[data-ghost]")!;
    expect(ghost).toHaveAttribute("data-state", "closing");
    expect(ghost).toHaveAttribute("inert");
    expect(ghost).toHaveTextContent("Poupança");
    await waitFor(() => expect(field).toHaveFocus());
    await played.find((item) => item.element === ghost)!.finish();
    expect(document.querySelector("[data-ghost]")).toBeNull();
  });
});

describe("change of theme", () => {
  afterEach(() => Reflect.deleteProperty(document, "startViewTransition"));
  it("fades when the browser can, and ends when the values are hidden", async () => {
    const skipTransition = vi.fn();
    const change = vi.fn();
    const start = vi.fn((run: () => void) => {
      run();
      return {
        ready: Promise.reject(new Error("skipped")),
        finished: new Promise(() => undefined),
        skipTransition,
      };
    });
    Object.assign(document, { startViewTransition: start });
    crossfade(change);
    expect(change).toHaveBeenCalledOnce();
    renderUi(<PrivacyToggle />);
    fireEvent.click(screen.getByRole("button"));
    expect(skipTransition).toHaveBeenCalledOnce();
    reduced = true;
    crossfade(change);
    expect(start).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledTimes(2);
  });
});
