import { describe, expect, it } from "vitest";
import {
  applyDisplay,
  e2e,
  signedIn,
  ui,
  setupBrowser,
} from "./support/harness";
import { watchEntityReads } from "./support/entity-reads";
import { seedAccount } from "./support/seed";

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
  it("fills the line with the page actions on a phone (D-75)", async () => {
    const { context, page } = await signedIn({
      hasTouch: true,
      isMobile: true,
    });
    const account = await seedAccount(context);
    for (const width of [390, 320]) {
      await applyDisplay(context, page, { ...portuguese, width });
      await page.goto(`${e2e().origin}/app/accounts/${account.id}`);
      const row = page.locator(".page-actions");
      await ui(
        row.getByRole("button", { name: "Editar conta", exact: true }),
      ).toBeEnabled();
      // The blank at the right of the last button of each line, in pixels.
      const blanks = await row.evaluate((element) => {
        const end = element.getBoundingClientRect().right;
        const lines = new Map<number, number>();
        for (const button of element.querySelectorAll(
          ':scope > button, :scope > a, :scope > :not(dialog) > [data-slot="button"]',
        )) {
          const box = button.getBoundingClientRect();
          const line = Math.round(box.top);
          lines.set(line, Math.max(lines.get(line) ?? 0, box.right));
        }
        return [...lines.values()].map((right) => Math.round(end - right));
      });
      expect(blanks.length, `${width}`).toBeGreaterThan(0);
      for (const blank of blanks)
        expect(blank, `${width}`).toBeLessThanOrEqual(1);
    }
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
