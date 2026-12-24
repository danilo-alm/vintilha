import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { BrowserContext } from "@playwright/test";
import {
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  signedInContext,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount, seedEntry } from "./support/seed";

setupBrowser();

const portuguese = { locale: "pt-BR", theme: "light", width: 360 } as const;
const english = { locale: "en", theme: "light", width: 1440 } as const;

describe("account lifecycle", () => {
  it("creates the first account from the empty collection", async () => {
    const { context, page } = await signedIn();
    await applyDisplay(context, page, portuguese);
    await page.goto(`${e2e().origin}/app/accounts`);
    await ui(
      page.getByText("Cadastre sua primeira conta", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Nova conta", exact: true }).click();
    await page
      .getByRole("button", { name: "Outro banco", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Não está na lista", exact: true })
      .click();
    await page
      .getByLabel("Nome da conta", { exact: true })
      .fill("Conta persistente sintética");
    await page
      .getByRole("button", { name: "Salvar conta", exact: true })
      .click();
    await ui(page).toHaveURL(/\/app\/accounts$/);
    await ui(
      page.getByRole("link", {
        name: "Conta persistente sintética",
        exact: true,
      }),
    ).toBeVisible();
    // D-37 and D-40: the card is one link with a next step, never an edit button.
    await ui(
      page.getByRole("button", { name: "Editar conta", exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Informar saldo", exact: true })
      .click();
    await ui(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await ui(page.getByRole("dialog")).toHaveCount(0);
  });
  it("shows a neutral zero and the next step before any balance reference (D-37)", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await applyDisplay(context, page, portuguese);
    await page.goto(`${e2e().origin}/app/accounts/${account.id}`);
    await ui(page.locator("[data-zero-state]").first()).toContainText(
      /R\$\s*0,00/u,
    );
    await ui(
      page.getByRole("button", { name: "Informar saldo inicial", exact: true }),
    ).toBeVisible();
    await ui(page.getByText("Indisponível")).toHaveCount(0);
  });
  it("edits on the detail page, and the new name survives a reload", async () => {
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await applyDisplay(context, page, portuguese);
    await page.goto(`${e2e().origin}/app/accounts/${account.id}`);
    await page
      .getByRole("button", { name: "Editar conta", exact: true })
      .click();
    await page.getByRole("button", { name: /^Nome/u }).click();
    await page
      .getByLabel("Nome da conta", { exact: true })
      .fill("Conta revisada sintética");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await ui(page.getByText("Conta salva.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
    const heading = page.getByRole("heading", {
      name: "Conta revisada sintética",
      exact: true,
    });
    await ui(heading).toBeVisible();
    await page.reload();
    await ui(heading).toBeVisible();
  });
  it("computes the account detail from synced entities, also after returning to the collection", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const account = await seedAccount(context, {
      nickname: "Conta revisita sintética",
    });
    const reads = watchEntityReads(page);
    await applyDisplay(context, page, portuguese);
    await page.goto(`${origin}/app/accounts/${account.id}`);
    await ui(
      page.getByRole("heading", {
        name: "Conta revisita sintética",
        exact: true,
      }),
    ).toBeVisible();

    await page
      .getByRole("link", { name: "Voltar às contas", exact: true })
      .click();
    const card = page.getByRole("link", {
      name: "Conta revisita sintética",
      exact: true,
    });
    await ui(card).toBeVisible();
    await card.click();
    await ui(
      page.getByRole("heading", {
        name: "Conta revisita sintética",
        exact: true,
      }),
    ).toBeVisible();
    expect(reads.projection).toEqual([]);
    const asked = reads.asked.flatMap((list) => list.split(","));
    expect(asked.length).toBe(new Set(asked).size);
  });
  it("archives and restores, hiding it from the active list meanwhile", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const account = await seedAccount(context, {
      nickname: "Conta arquivável",
    });
    await applyDisplay(context, page, portuguese);
    await page.goto(`${origin}/app/accounts/${account.id}`);
    await page
      .getByRole("button", { name: "Arquivar conta", exact: true })
      .click();
    await ui(
      page.getByRole("button", { name: "Restaurar conta", exact: true }),
    ).toBeVisible();
    await ui(
      page.getByRole("button", { name: "Novo lançamento", exact: true }),
    ).toHaveCount(0);
    await ui(page.getByText("Conta arquivada.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Desfazer", exact: true }).click();
    await page
      .getByRole("button", { name: "Arquivar conta", exact: true })
      .click();
    await ui(
      page.getByRole("button", { name: "Restaurar conta", exact: true }),
    ).toBeVisible();
    await page.goto(`${origin}/app/accounts`);
    await ui(
      page.getByText("Cadastre sua primeira conta", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Mais opções de contas", exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Contas arquivadas", exact: true })
      .click();
    await page
      .getByRole("link", { name: "Conta arquivável", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Restaurar conta", exact: true })
      .click();
    await ui(
      page.getByRole("button", { name: "Arquivar conta", exact: true }),
    ).toBeVisible();
  });
  it("records the opening balance and recalculates", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    await applyDisplay(context, page, english);
    await page.goto(`${origin}/app/accounts/${account.id}`);
    await page
      .getByRole("button", { name: "Enter opening balance", exact: true })
      .click();
    await page
      .getByLabel("Balance on that date (R$)", { exact: true })
      .fill("1500,50");
    const saved = page.waitForResponse(
      (response) =>
        response.url() === `${origin}/api/accounts/${account.id}/balance` &&
        response.request().method() === "PUT",
    );
    await page
      .getByRole("button", { name: "Save opening balance", exact: true })
      .click();
    expect((await saved).status()).toBe(200);
    await ui(
      page.getByText("Opening balance saved. The balance was recalculated."),
    ).toBeVisible();
    await ui(page.getByText(/1,500\.50/u).first()).toBeVisible();
  });
});

describe("account detail across languages, themes and widths", () => {
  let context: BrowserContext;
  let accountId: string;
  beforeAll(async () => {
    ({ context } = await signedInContext());
    const account = await seedAccount(context, {
      nickname: "Conta revisada sintética",
    });
    accountId = account.id;
    await seedEntry(context, accountId);
  });
  const displays: Display[] = (["pt-BR", "en"] as const).flatMap((locale) =>
    (["light", "dark"] as const).flatMap((theme) =>
      [360, 768, 1440].map((width) => ({ locale, theme, width })),
    ),
  );
  it.each(displays.map((display) => [displayName(display), display] as const))(
    "%s",
    async (_, display) => {
      const page = await context.newPage();
      await applyDisplay(context, page, display);
      await page.goto(`${e2e().origin}/app/accounts/${accountId}`);
      await ui(page.locator("html")).toHaveAttribute("lang", display.locale);
      await ui(page.locator("html")).toHaveClass(
        new RegExp(display.theme, "u"),
      );
      await ui(
        page.getByRole("heading", {
          name: "Conta revisada sintética",
          exact: true,
        }),
      ).toBeVisible();
      await expectNoOverflow(page);
      await expectAccessible(page);
      await mkdir(resolve("test-results/e2e"), { recursive: true });
      if (
        (display.locale === "pt-BR" &&
          display.theme === "light" &&
          display.width === 360) ||
        (display.locale === "en" &&
          display.theme === "dark" &&
          display.width === 1440)
      )
        await page.screenshot({
          path: resolve(
            `test-results/e2e/account-${display.locale}-${display.theme}-${display.width}.png`,
          ),
          fullPage: true,
        });
    },
  );
});
