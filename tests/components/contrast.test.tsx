import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "next-themes";
import { DisplayPreferences } from "@/modules/settings/components/display-preferences";
import { contrastKey, contrastScript, setContrast } from "@/lib/contrast";
import { renderUi } from "./render";

vi.mock("@/app/actions", () => ({ saveLocale: vi.fn() }));

const root = document.documentElement;
const listeners = new Set<() => void>();
let system = false;

beforeEach(() => {
  window.localStorage.clear();
  root.removeAttribute("data-contrast");
  listeners.clear();
  system = false;
  vi.stubGlobal("matchMedia", (media: string) => ({
    media,
    get matches() {
      return media.includes("prefers-contrast") && system;
    },
    addEventListener: (_: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) =>
      listeners.delete(listener),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});

const show = (locale: "pt-BR" | "en" = "pt-BR") => {
  renderUi(
    <ThemeProvider attribute="class">
      <DisplayPreferences />
    </ThemeProvider>,
    { locale },
  );
  return userEvent.setup();
};
/** The script that the page runs before the first paint. */
const boot = () => new Function(contrastScript)();

describe("before the first paint", () => {
  it.each([
    [null, false, null],
    [null, true, "more"],
    ["system", true, "more"],
    ["standard", true, null],
    ["more", false, "more"],
    ["unknown", false, null],
  ])("with %s stored and the system at %s sets %s", (stored, prefers, set) => {
    if (stored) window.localStorage.setItem(contrastKey, stored);
    system = prefers;
    boot();
    expect(root.getAttribute("data-contrast")).toBe(set);
  });
  it("follows the system where the browser keeps nothing", () => {
    const get = vi.spyOn(Storage.prototype, "getItem");
    get.mockImplementation(() => {
      throw new Error("blocked");
    });
    system = true;
    boot();
    get.mockRestore();
    expect(root).toHaveAttribute("data-contrast", "more");
  });
});

describe("the preference", () => {
  it("applies and remembers the choice, which wins over the system", async () => {
    system = true;
    const user = show();
    const field = screen.getByRole("combobox", { name: "Contraste" });
    expect(field).toHaveTextContent("Automático");
    await user.click(field);
    await user.click(screen.getByRole("option", { name: "Padrão" }));
    expect(root).not.toHaveAttribute("data-contrast");
    expect(window.localStorage.getItem(contrastKey)).toBe("standard");
    await user.click(field);
    await user.click(screen.getByRole("option", { name: "Maior" }));
    expect(root).toHaveAttribute("data-contrast", "more");
    expect(field).toHaveTextContent("Maior");
  });
  it("follows the system while open, only when automatic", () => {
    show();
    const turn = (on: boolean) =>
      act(() => {
        system = on;
        listeners.forEach((listener) => listener());
      });
    turn(true);
    expect(root).toHaveAttribute("data-contrast", "more");
    turn(false);
    expect(root).not.toHaveAttribute("data-contrast");
    act(() => setContrast("standard"));
    turn(true);
    expect(root).not.toHaveAttribute("data-contrast");
  });
  it("is named in English", () => {
    show("en");
    expect(
      screen.getByRole("combobox", { name: "Contrast" }),
    ).toHaveTextContent("Automatic");
  });
});
