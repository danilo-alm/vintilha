import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { moveAmongButtons } from "@/lib/move-among-buttons";
import { slideSelection } from "@/lib/slide-selection";
import { useGradualList } from "@/lib/use-gradual-list";

const box = (left: number, top: number, width = 40, height = 20) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;
const place = (element: Element, rect: DOMRect) =>
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);

describe("arrows among buttons", () => {
  /** Three on the first row, two on the second. */
  function Grid() {
    return (
      <div onKeyDown={moveAmongButtons}>
        {["a", "b", "c", "d", "e"].map((name) => (
          <button key={name}>{name}</button>
        ))}
        <input aria-label="busca" />
      </div>
    );
  }
  const button = (name: string) => screen.getByRole("button", { name });
  const press = (key: string) =>
    fireEvent.keyDown(document.activeElement!, { key });
  beforeEach(() => {
    render(<Grid />);
    ["a", "b", "c", "d", "e"].forEach((name, index) =>
      place(button(name), box((index % 3) * 50, Math.floor(index / 3) * 30)),
    );
  });

  it("walk in order and stop at the ends", () => {
    button("a").focus();
    press("ArrowLeft");
    expect(button("a")).toHaveFocus();
    press("ArrowRight");
    expect(button("b")).toHaveFocus();
  });

  it("go to the nearest one of the row above or below, also when it is incomplete", () => {
    button("c").focus();
    press("ArrowDown");
    expect(button("e")).toHaveFocus();
    press("ArrowDown");
    expect(button("e")).toHaveFocus();
    press("ArrowUp");
    expect(button("b")).toHaveFocus();
  });

  it("leave other keys and other controls alone", () => {
    button("a").focus();
    expect(press("Enter")).toBe(true);
    screen.getByLabelText("busca").focus();
    expect(press("ArrowRight")).toBe(true);
    expect(screen.getByLabelText("busca")).toHaveFocus();
  });
});

describe("long list in steps", () => {
  const items = Array.from({ length: 70 }, (_, index) => index);
  function List({ name }: { name?: string }) {
    const { shown, left, show, setButton } = useGradualList(items, name);
    return (
      <>
        <output>{`${shown.length} de ${items.length}`}</output>
        <button ref={setButton} onClick={show}>
          {`faltam ${left}`}
        </button>
      </>
    );
  }

  it("shows everything without a key", () => {
    render(<List />);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("70 de 70")).toBeInTheDocument();
  });

  it("opens the next step when the end comes near, and remembers it", () => {
    let near: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: typeof near) {
          near = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const { unmount } = render(<List name="lista-longa" />);
    expect(screen.getByText("30 de 70")).toBeInTheDocument();
    act(() => near([{ isIntersecting: false }]));
    expect(screen.getByText("30 de 70")).toBeInTheDocument();
    act(() => near([{ isIntersecting: true }]));
    expect(screen.getByText("60 de 70")).toBeInTheDocument();
    unmount();
    render(<List name="lista-longa" />);
    expect(screen.getByText("60 de 70")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "faltam 10" }));
    expect(screen.getByText("70 de 70")).toBeInTheDocument();
  });
});

describe("selection that slides", () => {
  const animations: { onfinish: (() => void) | null; cancel: () => void }[] =
    [];
  const original = Element.prototype.animate;
  beforeEach(() => {
    animations.length = 0;
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    Element.prototype.animate = vi.fn(() => {
      const animation = { onfinish: null, cancel: vi.fn() };
      animations.push(animation);
      return animation as unknown as Animation;
    });
  });
  afterEach(() => {
    Element.prototype.animate = original;
    document.body.innerHTML = "";
  });

  function links() {
    document.body.innerHTML = `<nav><a id="a" href="/a" aria-current="page">A</a><a id="b" href="/b">B</a></nav>`;
    const nav = document.querySelector("nav")!;
    const [a, b] = [...nav.querySelectorAll("a")] as [
      HTMLAnchorElement,
      HTMLAnchorElement,
    ];
    place(nav, box(0, 0, 100));
    place(a, box(0, 0));
    place(b, box(50, 0));
    return { nav, a, b };
  }
  const piece = () => document.querySelector("[data-slide]");
  const select = async (from: Element, to: Element) => {
    from.removeAttribute("aria-current");
    to.setAttribute("aria-current", "page");
    await Promise.resolve();
  };

  it("carries the look to the new option and leaves nothing behind", async () => {
    const { nav, a, b } = links();
    const stop = slideSelection(nav);
    expect(piece()).toBeNull();
    await select(a, b);
    expect(piece()).toHaveAttribute("aria-hidden", "true");
    expect(b.style.getPropertyValue("background-image")).toBe("none");
    animations[0]!.onfinish!();
    expect(piece()).toBeNull();
    expect(b.style.getPropertyValue("background-image")).toBe("");
    stop();
  });

  it("turns back midway without waiting for the first trip", async () => {
    const { nav, a, b } = links();
    const stop = slideSelection(nav);
    await select(a, b);
    place(piece()!, box(25, 0));
    await select(b, a);
    expect(animations[0]!.cancel).toHaveBeenCalled();
    animations[0]!.onfinish!();
    expect(piece()).not.toBeNull();
    animations[1]!.onfinish!();
    expect(piece()).toBeNull();
    stop();
  });

  it("waits at the pressed link while its page is still coming", async () => {
    const { nav, a, b } = links();
    const stop = slideSelection(nav);
    b.innerHTML = "<i data-asked></i>";
    await Promise.resolve();
    animations[0]!.onfinish!();
    expect(piece()).not.toBeNull();
    await select(a, b);
    expect(piece()).toBeNull();
    stop();
  });

  it("goes on from where it was in the page that left", () => {
    const first = links();
    slideSelection(first.nav, "areas")();
    const next = links();
    next.a.removeAttribute("aria-current");
    next.b.setAttribute("aria-current", "page");
    const stop = slideSelection(next.nav, "areas");
    expect(piece()).not.toBeNull();
    stop();
    expect(piece()).toBeNull();
  });

  it("only changes the look when the person asks for less motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { nav, a, b } = links();
    const stop = slideSelection(nav);
    await select(a, b);
    expect(piece()).toBeNull();
    stop();
  });
});
