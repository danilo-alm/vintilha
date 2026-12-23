import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CollectionCard } from "@/components/ui/collection-card";
import {
  InstitutionIdentity,
  InstitutionMark,
} from "@/components/financial/institution-identity";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { visualPrivacyCookie } from "@/lib/visual-privacy";
import { Amount } from "@/components/financial/amount";
import { renderUi } from "./render";

const text = (element: HTMLElement) =>
  element.textContent?.replace(/\s/gu, " ");

describe("MoneyValue", () => {
  it("formats by locale, not by language of the currency", () => {
    const { container, unmount } = renderUi(<MoneyValue value="1234.5" />);
    expect(text(container)).toBe("R$ 1.234,50");
    unmount();
    const english = renderUi(<MoneyValue value="1234.5" />, { locale: "en" });
    expect(text(english.container)).toBe("R$1,234.50");
  });
  it("keeps a foreign account in its own currency", () => {
    const { container } = renderUi(<MoneyValue value="10.00" currency="USD" />);
    expect(text(container)).toContain("US$");
  });
  describe("a value that could not be calculated (D-37)", () => {
    it("shows a neutral zero instead of a placeholder", () => {
      const { container } = renderUi(<MoneyValue value={null} />);
      expect(text(container)).toContain("R$ 0,00");
      expect(container.querySelector("[data-zero-state]")).toHaveClass(
        "text-muted-foreground",
      );
    });
    it("tells a screen reader it is not a real zero", () => {
      const { container } = renderUi(<MoneyValue value={null} />);
      expect(container.querySelector(".sr-only")?.textContent).toMatch(
        /não calculado/iu,
      );
    });
    it("is not presented that way for a true zero", () => {
      const { container } = renderUi(<MoneyValue value="0.00" />);
      expect(container.querySelector("[data-zero-state]")).toBeNull();
    });
    it("is never styled as a loss", () => {
      const { container } = renderUi(<MoneyValue value={null} tone="auto" />);
      expect(container.querySelector(".text-danger")).toBeNull();
    });
  });
  describe("automatic tone", () => {
    it.each([
      ["-10.00", "text-danger"],
      ["0.00", "text-muted-foreground"],
    ])("colors %s with %s", (value, name) => {
      const { container } = renderUi(<MoneyValue value={value} tone="auto" />);
      expect(container.querySelector("[data-amount]")).toHaveClass(name);
    });
    it("leaves a positive value in the default color", () => {
      const { container } = renderUi(<MoneyValue value="10.00" tone="auto" />);
      const amount = container.querySelector("[data-amount]");
      expect(amount).not.toHaveClass("text-danger");
      expect(amount).not.toHaveClass("text-muted-foreground");
    });
    it("does not treat negative zero as a loss", () => {
      const { container } = renderUi(<MoneyValue value="-0.00" tone="auto" />);
      expect(container.querySelector("[data-amount]")).not.toHaveClass(
        "text-danger",
      );
    });
  });
  describe("privacy mode", () => {
    it.each(["1234.56", "-1234.56", "0.00"])(
      "hides %s from the screen and the document",
      (value) => {
        const { container } = renderUi(<MoneyValue value={value} />, {
          hidden: true,
        });
        expect(container.textContent).toContain("••••");
        expect(container.textContent).not.toMatch(/\d/u);
      },
    );
    it("does not reveal a null value either", () => {
      const { container } = renderUi(<MoneyValue value={null} />, {
        hidden: true,
      });
      expect(container.textContent).not.toMatch(/\d/u);
    });
    it.each(["-10.00", "0.00"])(
      "does not reveal the sign or a zero of %s through color",
      (value) => {
        const { container } = renderUi(
          <MoneyValue value={value} tone="auto" />,
          { hidden: true },
        );
        const amount = container.querySelector("[data-amount]");
        expect(amount).not.toHaveClass("text-danger");
        expect(amount).not.toHaveClass("text-muted-foreground");
      },
    );
    it("names what is hidden for a screen reader", () => {
      const { container } = renderUi(<MoneyValue value="1.00" />, {
        hidden: true,
      });
      expect(container.querySelector(".sr-only")?.textContent).toBeTruthy();
    });
  });
});

describe("large amounts", () => {
  const amount = (value: string, hidden = false) =>
    renderUi(
      <Amount value={value} hidden={hidden} hiddenLabel="Valor oculto" />,
    ).container.querySelector("[data-amount]");
  it("marks an amount from a million up so its tile can make room", () => {
    expect(amount("R$ 1.234.567,89")).toHaveAttribute("data-long");
    expect(amount("R$ 999.999,99")).not.toHaveAttribute("data-long");
  });
  it("does not let a hidden amount show how large it is", () => {
    expect(amount("R$ 1.234.567,89", true)).not.toHaveAttribute("data-long");
  });
});

describe("financial privacy preference", () => {
  function Toggle() {
    const { hidden, setHidden } = useFinancialPrivacy();
    return (
      <button onClick={() => setHidden((value) => !value)}>
        {hidden ? "oculto" : "visível"}
      </button>
    );
  }
  it("remembers the choice in a cookie that holds only the preference", async () => {
    renderUi(<Toggle />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button"));
    expect(screen.getByRole("button")).toHaveTextContent("oculto");
    expect(document.cookie).toContain(`${visualPrivacyCookie}=hidden`);
    await user.click(screen.getByRole("button"));
    expect(document.cookie).toContain(`${visualPrivacyCookie}=visible`);
  });
  it("demands its provider", () => {
    expect(() => useFinancialPrivacy()).toThrow();
  });
});

describe("institution identity (D-38)", () => {
  it("keeps the logo decorative: the name is what identifies", () => {
    const { container } = renderUi(
      <InstitutionIdentity name="Banco Sintético" logo="/institutions/x.svg" />,
    );
    expect(screen.getByText("Banco Sintético")).toBeVisible();
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });
  it("falls back to a neutral mark without a validated logo", () => {
    const { container } = renderUi(<InstitutionMark accent="#123456" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector("[aria-hidden]")).toHaveStyle(
      "--institution-accent: #123456",
    );
  });
  it("offers the full text of a compact name", () => {
    renderUi(
      <InstitutionIdentity name="Nome muito longo" detail="Ag" compact />,
    );
    expect(screen.getByTitle("Nome muito longo")).toBeInTheDocument();
    expect(screen.getByTitle("Ag")).toBeInTheDocument();
  });
  it("omits the detail when there is none", () => {
    const { container } = renderUi(<InstitutionIdentity name="Só nome" />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });
});

describe("CollectionCard", () => {
  const base = {
    id: "card",
    href: "/app/accounts/1",
    title: "Conta Sintética",
    subtitle: "Corrente",
    primary: <span>R$ 10,00</span>,
  };
  it("makes the whole card one link named by the item", () => {
    renderUi(<CollectionCard {...base} />);
    const link = screen.getByRole("link", { name: "Conta Sintética" });
    expect(link).toHaveAttribute("href", "/app/accounts/1");
    expect(link).toHaveClass("after:absolute", "after:inset-0");
  });
  it("describes the link with what the card reads", () => {
    renderUi(
      <CollectionCard
        {...base}
        footer={<span>Rodapé</span>}
        badges={<span>Favorita</span>}
      />,
    );
    expect(screen.getByRole("link")).toHaveAccessibleDescription(
      "Corrente R$ 10,00 Rodapé Favorita",
    );
  });
  it("references only areas that exist", () => {
    renderUi(<CollectionCard {...base} />);
    const ids = screen
      .getByRole("link")
      .getAttribute("aria-describedby")!
      .split(" ");
    expect(ids).toEqual(["card-meta", "card-primary"]);
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull();
  });
  it("keeps the next-step action outside the link and above its overlay", () => {
    renderUi(<CollectionCard {...base} action={<button>Informar</button>} />);
    const action = screen.getByRole("button", { name: "Informar" });
    expect(within(screen.getByRole("link")).queryByRole("button")).toBeNull();
    expect(action.parentElement).toHaveClass("relative", "z-10");
  });
  it("uses a custom mark instead of the institution's", () => {
    const { container } = renderUi(
      <CollectionCard
        {...base}
        logo="/x.svg"
        mark={<i data-testid="mark" />}
      />,
    );
    expect(screen.getByTestId("mark")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
  it("shows focus around the whole card", () => {
    const { container } = renderUi(<CollectionCard {...base} />);
    expect(container.firstElementChild!.className).toContain(
      "has-[a:focus-visible]:outline-2",
    );
  });
});
