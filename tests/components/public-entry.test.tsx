import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTranslator } from "next-intl";
import Home from "@/app/page";
import LoginPage from "@/app/login/page";
import RegisterPage from "@/app/register/page";
import { ProductImage } from "@/components/landing/product-image";
import { QuestionList } from "@/components/landing/question-list";
import pt from "@/messages/pt-BR.json";
import { renderUi } from "./render";

const visitor = vi.hoisted(() => ({ destination: "/login", open: true }));
vi.mock("@/entrypoints/public-home", () => ({
  publicHomeDestination: async () => visitor.destination,
}));
vi.mock("@/bootstrap/runtime-config", () => ({
  registrationOpen: () => visitor.open,
}));
vi.mock("@/modules/preferences/actions", () => ({}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "Landing") =>
    createTranslator({ locale: "pt-BR", messages: pt, namespace }),
}));

beforeEach(() => {
  visitor.destination = "/login";
  visitor.open = true;
});
const show = async (page: Promise<ReactElement>) => renderUi(await page);
const login = () => LoginPage({ searchParams: Promise.resolve({}) });
const hrefs = (name: string) =>
  screen
    .queryAllByRole("link", { name })
    .map((link) => link.getAttribute("href"));

describe("the landing", () => {
  it("leads to sign-up while it is open, with signing in beside it", async () => {
    await show(Home());
    expect(hrefs("Criar conta")).toEqual(Array(3).fill("/register"));
    expect(hrefs("Entrar")).toEqual(["/login"]);
    expect(hrefs("Já tenho conta")).toEqual(["/login"]);
    expect(screen.queryByText(/cadastro está fechado/u)).toBeNull();
  });
  it("offers no account while sign-up is closed, and says so", async () => {
    visitor.open = false;
    const { container } = await show(Home());
    expect(container).not.toHaveTextContent(/criar (a )?conta/iu);
    expect(container.querySelector('a[href="/register"]')).toBeNull();
    expect(new Set(hrefs("Entrar"))).toEqual(new Set(["/login"]));
    expect(screen.getByText(/cadastro está fechado/u)).toBeInTheDocument();
  });
  it("takes who is signed in to their workspace", async () => {
    visitor.destination = "/app";
    const { container } = await show(Home());
    expect(hrefs("Abrir meu espaço")).toEqual(Array(3).fill("/app"));
    expect(
      container.querySelector('a[href="/login"], a[href="/register"]'),
    ).toBeNull();
  });
  it("shows neither a price section nor an empty link", async () => {
    const { container } = await show(Home());
    expect(container.querySelector("#preco")).toBeNull();
    expect(container).not.toHaveTextContent(/em breve|termos|privacidade/iu);
    for (const link of screen.getAllByRole("link")) {
      const href = link.getAttribute("href")!;
      expect(href).not.toBe("#");
      if (href.startsWith("#"))
        expect(container.querySelector(href)).not.toBeNull();
    }
  });
  it("asks for haste only for the opening's screens", async () => {
    const { container } = await show(Home());
    const urgent = [
      ...container.querySelectorAll('img[fetchpriority="high"]'),
    ].map((image) => image.getAttribute("src"));
    expect(urgent).toEqual([
      "/product/overview-pt-BR-light-wide.webp",
      "/product/overview-pt-BR-dark-wide.webp",
      "/product/home-pt-BR-light-phone.webp",
      "/product/home-pt-BR-dark-phone.webp",
    ]);
    for (const image of container.querySelectorAll("img[src^='/product/']"))
      expect(image.getAttribute("alt")!.length).toBeGreaterThan(40);
  });
  it("orders its headings without skipping a level", async () => {
    await show(Home());
    const levels = screen
      .getAllByRole("heading")
      .map((heading) => Number(heading.tagName.slice(1)));
    expect(levels[0]).toBe(1);
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    levels.forEach((level, index) => {
      if (index) expect(level - levels[index - 1]!).toBeLessThanOrEqual(1);
    });
  });
});

describe("signing in and signing up", () => {
  it("links each to the other while sign-up is open", async () => {
    const { unmount } = await show(login());
    expect(hrefs("Criar conta")).toEqual(["/register"]);
    unmount();
    await show(RegisterPage());
    expect(hrefs("Entrar")).toEqual(["/login"]);
  });
  it("does not offer an account while sign-up is closed", async () => {
    visitor.open = false;
    await show(login());
    expect(hrefs("Criar conta")).toEqual([]);
    expect(screen.getByRole("main")).toHaveTextContent(
      "O cadastro está fechado no momento.",
    );
    await expect(RegisterPage()).rejects.toThrow("redirect:/login");
  });
  it("sends who is signed in onwards from both", async () => {
    visitor.destination = "/app";
    await expect(login()).rejects.toThrow("redirect:/app");
    await expect(RegisterPage()).rejects.toThrow("redirect:/app");
  });
  it("offers no password recovery, which does not exist yet", async () => {
    const { container } = await show(login());
    expect(container).not.toHaveTextContent(/esqueci/iu);
  });
  it("tells who arrives what comes next, and that it will be paid", async () => {
    await show(RegisterPage());
    const context = screen.getByRole("complementary", {
      name: "O que acontece depois",
    });
    expect(within(context).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByRole("main")).toHaveTextContent(
      "O Vintilha será um serviço por assinatura. O preço ainda não foi definido.",
    );
  });
});

describe("QuestionList", () => {
  it("opens one answer at a time and keeps the others on the page", async () => {
    renderUi(
      <QuestionList
        questions={["a", "b"].map((key) => ({
          key,
          question: `Pergunta ${key}`,
          wide: <p>Tela larga {key}</p>,
          phone: <p>Tela de celular {key}</p>,
        }))}
      />,
    );
    const [first, second] = screen.getAllByRole("button");
    const open = (key: string) =>
      [`Tela larga ${key}`, `Tela de celular ${key}`].map(
        (text) => !screen.getByText(text).closest(".hidden:not(.lg\\:flex)"),
      );
    expect(first).toHaveAttribute("aria-expanded", "true");
    expect(open("a")).toEqual([true, true]);
    expect(open("b")).toEqual([false, false]);
    second!.focus();
    await userEvent.keyboard("{Enter}");
    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveAttribute("aria-expanded", "true");
    expect(open("a")).toEqual([false, false]);
    expect(open("b")).toEqual([true, true]);
    // Pressing the open one leaves its answer in place: there is always one to look at.
    await userEvent.click(second!);
    expect(second).toHaveAttribute("aria-expanded", "true");
    for (const id of second!.getAttribute("aria-controls")!.split(" "))
      expect(document.getElementById(id)).toHaveTextContent(/ b$/u);
  });
});

describe("ProductImage", () => {
  const show = (locale: string, priority?: boolean) => [
    ...renderUi(
      <ProductImage
        screen="days"
        size="phone"
        locale={locale}
        alt="Próximos 14 dias"
        priority={priority}
      />,
    ).container.querySelectorAll("img"),
  ];
  it("serves one image for each theme, untouched, with its space reserved", () => {
    const [light, dark] = show("en");
    expect(light).toHaveAttribute("src", "/product/days-en-light-phone.webp");
    expect(dark).toHaveAttribute("src", "/product/days-en-dark-phone.webp");
    for (const image of [light!, dark!]) {
      expect(Number(image.getAttribute("width"))).toBeGreaterThan(300);
      expect(Number(image.getAttribute("height"))).toBeGreaterThan(100);
      // Lazy also with priority, or the hidden theme would be downloaded too.
      expect(image).toHaveAttribute("loading", "lazy");
      expect(image).not.toHaveAttribute("fetchpriority");
    }
    for (const image of show("en", true)) {
      expect(image).toHaveAttribute("fetchpriority", "high");
      expect(image).toHaveAttribute("loading", "lazy");
    }
  });
  it("falls back to pt-BR files for any other language", () => {
    expect(show("es")[0]!.getAttribute("src")).toContain("-pt-BR-");
  });
});
