import { act, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductImage } from "@/components/landing/product-image";
import { ScrollReveal } from "@/components/landing/scroll-reveal";

const images = (container: HTMLElement) => [
  ...container.querySelectorAll("img"),
];

describe("ProductImage", () => {
  it("offers the 1x and 2x desktop files with the real rendered size", () => {
    const { container } = render(
      <ProductImage
        screen="accounts"
        locale="en"
        alt="Fictional accounts"
        sizes="957px"
      />,
    );
    const [light, dark] = images(container);
    expect(light).toHaveAttribute(
      "srcset",
      "/product/accounts-en-light-1280.webp 1280w, /product/accounts-en-light.webp 2560w",
    );
    expect(light).toHaveAttribute("sizes", "957px");
    expect(dark?.getAttribute("srcset")).toContain("accounts-en-dark.webp");
  });
  it("never sends the screenshots through the image optimizer", () => {
    const { container } = render(
      <ProductImage screen="review" locale="pt-BR" alt="" sizes="100vw" />,
    );
    expect(container.innerHTML).not.toContain("/_next/image");
  });
  it("uses native tablet and phone captures in a window", () => {
    const { container } = render(
      <ProductImage screen="budgets" locale="pt-BR" alt="" sizes="100vw" />,
    );
    const sources = [...container.querySelectorAll("source")].slice(0, 2);
    expect(sources.map((source) => source.media)).toEqual([
      "(max-width: 639px)",
      "(max-width: 1023px)",
    ]);
    expect(sources[0]?.srcset).toBe(
      "/product/budgets-pt-BR-light-mobile.webp 1170w",
    );
    expect(sources[1]?.srcset).toBe(
      "/product/budgets-pt-BR-light-tablet.webp 1536w",
    );
    expect(sources[0]?.getAttribute("width")).toBe("390");
    expect(sources[1]?.getAttribute("height")).toBe("1024");
  });
  it("keeps a panel on the tablet capture at desktop widths", () => {
    const { container } = render(
      <ProductImage
        screen="goals"
        locale="en"
        alt=""
        sizes="50vw"
        layout="panel"
      />,
    );
    const [light] = images(container);
    expect(light).toHaveAttribute("src", "/product/goals-en-light-tablet.webp");
    expect(light).toHaveAttribute("width", "768");
    expect(container.querySelectorAll("source")).toHaveLength(2);
  });
  it("keeps the hero's device on the phone capture at every width", () => {
    const { container } = render(
      <ProductImage
        screen="overview-private"
        locale="en"
        alt=""
        sizes="240px"
        layout="phone"
      />,
    );
    const [light] = images(container);
    expect(container.querySelectorAll("source")).toHaveLength(0);
    expect(light).toHaveAttribute(
      "src",
      "/product/overview-private-en-light-mobile.webp",
    );
    expect(light).toHaveAttribute("height", "844");
  });
  it("prioritizes only the eager hero image", () => {
    const hero = render(
      <ProductImage
        screen="overview-private"
        locale="en"
        alt="Hero"
        sizes="1090px"
        eager
      />,
    );
    for (const image of images(hero.container)) {
      expect(image).toHaveAttribute("loading", "eager");
      expect(image).toHaveAttribute("fetchpriority", "high");
    }
    hero.unmount();
    const below = render(
      <ProductImage screen="review" locale="en" alt="Below" sizes="957px" />,
    );
    for (const image of images(below.container)) {
      expect(image).toHaveAttribute("loading", "lazy");
      expect(image).toHaveAttribute("decoding", "async");
      expect(image).not.toHaveAttribute("fetchpriority");
    }
  });
  it("falls back to pt-BR files for any other language", () => {
    const { container } = render(
      <ProductImage screen="accounts" locale="es" alt="Conta" sizes="100vw" />,
    );
    expect(images(container)[0]?.getAttribute("src")).toContain("-pt-BR-");
  });
  it("exposes the description to assistive technology once per theme", () => {
    render(
      <ProductImage
        screen="accounts"
        locale="en"
        alt="Fictional accounts"
        sizes="100vw"
      />,
    );
    expect(
      screen.getAllByRole("img", { name: "Fictional accounts", hidden: true }),
    ).toHaveLength(2);
  });
});

describe("ScrollReveal", () => {
  let observed: IntersectionObserverCallback | undefined;
  let disconnect: ReturnType<typeof vi.fn>;
  let reduced = false;
  let listener: (() => void) | undefined;
  let top = 2000;
  const scrollIntoView = () =>
    act(() =>
      observed?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
  const mount = () =>
    render(
      <ScrollReveal className="frame">
        <span>capture</span>
      </ScrollReveal>,
    ).container.querySelector<HTMLElement>("[data-reveal]")!;

  beforeEach(() => {
    observed = undefined;
    disconnect = vi.fn();
    reduced = false;
    listener = undefined;
    top = 2000;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          observed = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return reduced && query.includes("reduce");
      },
      addEventListener: (_: string, callback: () => void) => {
        listener = callback;
      },
      removeEventListener: vi.fn(),
    }));
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ top, bottom: top + 100 }) as DOMRect,
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("waits below the fold and reveals once", () => {
    const element = mount();
    expect(element.dataset.reveal).toBe("pending");
    scrollIntoView();
    expect(element.dataset.reveal).toBe("done");
    expect(disconnect).toHaveBeenCalled();
  });
  it("still reveals when effects run twice on the same element", () => {
    const element = render(
      <StrictMode>
        <ScrollReveal />
      </StrictMode>,
    ).container.querySelector<HTMLElement>("[data-reveal]")!;
    expect(element.dataset.reveal).toBe("pending");
    scrollIntoView();
    expect(element.dataset.reveal).toBe("done");
  });
  it("leaves what is already on screen untouched", () => {
    top = 10;
    expect(mount().dataset.reveal).toBe("static");
    expect(observed).toBeUndefined();
  });
  it("never hides anything under reduced motion", () => {
    reduced = true;
    expect(mount().dataset.reveal).toBe("static");
    expect(observed).toBeUndefined();
  });
  it("shows pending content when the preference changes mid-visit", () => {
    const element = mount();
    reduced = true;
    act(() => listener?.());
    expect(element.dataset.reveal).toBe("static");
    expect(disconnect).toHaveBeenCalled();
  });
  it("does not hide revealed content again when the preference changes back", () => {
    const element = mount();
    scrollIntoView();
    act(() => listener?.());
    expect(element.dataset.reveal).toBe("done");
  });
  it("stays visible without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    Reflect.deleteProperty(window, "IntersectionObserver");
    expect(mount().dataset.reveal).toBe("");
  });
});
