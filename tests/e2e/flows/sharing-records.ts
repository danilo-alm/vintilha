import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, type Page, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Real forms and APIs, only synthetic names and values in the disposable database. */
export async function verifySharingRecords(
  page: Page,
  context: BrowserContext,
  origin: string,
) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const post = (path: string, data: unknown) =>
    context.request.post(`${origin}${path}`, { headers: { origin }, data });
  const accountResponse = await post("/api/accounts", {
    nickname: "Caixa de acertos sintético",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  expect(accountResponse.status()).toBe(201);
  const { account } = await accountResponse.json();
  await context.addCookies([
    { name: "vintilha-locale", value: "pt-BR", url: origin },
  ]);
  await page.goto(`${origin}/app/sharing`);
  await page.getByRole("button", { name: "Novo acerto", exact: true }).click();
  let dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Dividir uma despesa", exact: true })
    .click();
  await dialog
    .locator("form:visible")
    .getByLabel("Descrição", { exact: true })
    .fill("Jantar sintético dividido");
  await dialog
    .locator("form:visible")
    .getByLabel("Total", { exact: true })
    .fill("100,01");
  await dialog
    .locator("form:visible")
    .getByLabel("Nome da pessoa 1", { exact: true })
    .fill("Pessoa da divisão sintética");
  await dialog
    .getByRole("button", { name: "Trocar tipo", exact: true })
    .click();
  await dialog
    .getByRole("button", {
      name: "Registrar um valor entre pessoas",
      exact: true,
    })
    .click();
  await dialog
    .locator("form:visible")
    .getByLabel("Quem te deve?", { exact: true })
    .fill("Rascunho sintético preservado");
  await dialog
    .locator("form:visible")
    .getByLabel("Valor", { exact: true })
    .fill("42,00");
  await dialog
    .getByRole("button", { name: "Trocar tipo", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Dividir uma despesa", exact: true })
    .click();
  await expect(
    dialog.locator("form:visible").getByLabel("Descrição", { exact: true }),
  ).toHaveValue("Jantar sintético dividido");
  await expect(
    dialog.locator("form:visible").getByLabel("Total", { exact: true }),
  ).toHaveValue("100,01");
  await dialog
    .getByRole("button", { name: "Trocar tipo", exact: true })
    .click();
  await dialog
    .getByRole("button", {
      name: "Registrar um valor entre pessoas",
      exact: true,
    })
    .click();
  await expect(
    dialog.locator("form:visible").getByLabel("Quem te deve?", { exact: true }),
  ).toHaveValue("Rascunho sintético preservado");
  await expect(
    dialog.locator("form:visible").getByLabel("Valor", { exact: true }),
  ).toHaveValue("42,00");
  await dialog
    .getByRole("button", { name: "Trocar tipo", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Dividir uma despesa", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "Salvar divisão", exact: true })
    .click();
  // The isolated Next dev server compiles mutation routes on first use.
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  const read = async () =>
    (await context.request.get(`${origin}/api/sharing`)).json();
  let state = await read();
  expect(state.expenses).toHaveLength(1);
  expect(state.expenses[0]).toMatchObject({
    disbursed: "100.01",
    myShare: "50.01",
  });
  await page.getByRole("button", { name: "Novo acerto", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", {
      name: "Registrar um valor entre pessoas",
      exact: true,
    })
    .click();
  await expect(
    dialog.locator("form:visible").getByLabel("Quem te deve?", { exact: true }),
  ).toHaveValue("");
  await dialog
    .locator("form:visible")
    .getByLabel("Quem te deve?", { exact: true })
    .fill(
      "Pessoa avulsa sintética com nome muito longo para testar quebra de linha",
    );
  await expect(
    dialog.getByRole("radio", { name: "Vou receber", exact: true }),
  ).toBeChecked();
  await expect(
    dialog.locator("form:visible").getByLabel("Quem recebe", { exact: true }),
  ).toHaveCount(0);
  await dialog
    .locator("form:visible")
    .getByLabel("Descrição", { exact: true })
    .fill(
      "Valor avulso sintético para revisão de direção e pagamentos parciais",
    );
  await dialog
    .locator("form:visible")
    .getByLabel("Valor", { exact: true })
    .fill("1234,56");
  await dialog
    .getByRole("button", { name: "Salvar valor", exact: true })
    .click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  state = await read();
  expect(state.obligations).toHaveLength(1);
  const incoming = state.obligations[0];
  await page.goto(`${origin}/app/sharing/${incoming.id}`);
  await expect(page.getByRole("main")).not.toContainText("Minha parte");
  await page
    .getByRole("button", { name: "Registrar acerto", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .locator("form:visible")
    .getByLabel("Valor (R$)", { exact: true })
    .fill("1234,57");
  await dialog
    .getByRole("button", { name: "Registrar recebimento", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Informe um valor maior que zero",
  );
  await expect(
    dialog.locator("form:visible").getByLabel("Valor (R$)", { exact: true }),
  ).toBeFocused();
  await dialog
    .locator("form:visible")
    .getByLabel("Valor (R$)", { exact: true })
    .fill("23456");
  await expect(
    dialog.locator("form:visible").getByLabel("Valor (R$)", { exact: true }),
  ).toHaveValue("234,56");
  await dialog
    .getByRole("button", { name: "Registrar recebimento", exact: true })
    .click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  state = await read();
  expect(state.obligations[0]).toMatchObject({ open: "1000.00" });
  const reimbursement = state.obligations[0].settlements[0];
  await expect(
    page.getByRole("link", { name: "Ver reembolso", exact: true }),
  ).toHaveAttribute("href", `/app/transactions/${reimbursement.entryId}`);
  await page.goto(`${origin}/app/sharing`);
  await page.getByRole("button", { name: "Novo acerto", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", {
      name: "Registrar um valor entre pessoas",
      exact: true,
    })
    .click();
  await dialog
    .locator("form:visible")
    .getByLabel("Quem te deve?", { exact: true })
    .fill("Credor sintético");
  await dialog
    .getByRole("radio", { name: "Vou pagar", exact: true })
    .press("Space");
  await expect(
    dialog
      .locator("form:visible")
      .getByLabel("A quem você deve?", { exact: true }),
  ).toHaveValue("Credor sintético");
  await expect(
    dialog.getByRole("radio", { name: "Vou pagar", exact: true }),
  ).toBeChecked();
  await dialog
    .locator("form:visible")
    .getByLabel("Descrição", { exact: true })
    .fill("Valor sintético que eu devo");
  await dialog
    .locator("form:visible")
    .getByLabel("Valor", { exact: true })
    .fill("7500");
  await dialog
    .getByRole("button", { name: "Salvar valor", exact: true })
    .click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  state = await read();
  const outgoing = state.obligations.find(
    (item: { debtor: string }) => item.debtor === "__me__",
  );
  await page.goto(`${origin}/app/sharing/${outgoing.id}`);
  await page
    .getByRole("button", { name: "Registrar acerto", exact: true })
    .click();
  dialog = page.getByRole("dialog");
  await dialog
    .locator("form:visible")
    .getByLabel("Valor (R$)", { exact: true })
    .fill("2500");
  await dialog
    .getByRole("button", { name: "Registrar pagamento", exact: true })
    .click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  expect(
    (await read()).obligations.find(
      (item: { id: string }) => item.id === outgoing.id,
    )?.open,
  ).toBe("50.00");
  // Extreme values, a paid record and an optional linked expense exercise collection layout.
  const linkedResponse = await post("/api/ledger/entries", {
    requestId: randomUUID(),
    details: {
      kind: "expense",
      amount: "100.01",
      currency: "BRL",
      accountId: account.id,
      destinationAccountId: null,
      date: "2026-11-04",
      destinationDate: null,
      description: "Despesa sintética ligada",
      payee: "",
      notes: "",
      categoryId: null,
      tagIds: [],
      status: "posted",
    },
  });
  expect(linkedResponse.ok()).toBe(true);
  const linked = await linkedResponse.json();
  await page.goto(`${origin}/app/sharing`);
  await page.getByRole("button", { name: "Novo acerto", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Dividir uma despesa", exact: true })
    .click();
  const splitForm = dialog.locator("form:visible");
  await expect(
    splitForm.getByLabel("Lançamento ligado", { exact: true }),
  ).not.toBeVisible();
  await splitForm
    .getByText("Ligar a um lançamento (opcional)", { exact: true })
    .click();
  await splitForm.getByLabel("Lançamento ligado", { exact: true }).click();
  await page.getByRole("option", { name: /Despesa sintética ligada/ }).click();
  await expect(splitForm.getByLabel("Total", { exact: true })).toHaveValue(
    "100,01",
  );
  await expect(splitForm.getByLabel("Total", { exact: true })).toHaveAttribute(
    "readonly",
    "",
  );
  await splitForm
    .getByLabel("Descrição", { exact: true })
    .fill("Divisão sintética com lançamento opcional");
  await splitForm
    .getByLabel("Nome da pessoa 1", { exact: true })
    .fill("Participante sintético");
  await splitForm
    .getByRole("radio", { name: "Proporção", exact: true })
    .press("Space");
  await splitForm.getByLabel("Proporção de Você", { exact: true }).fill("1");
  await splitForm
    .getByLabel("Proporção de Participante sintético", { exact: true })
    .fill("2");
  await splitForm
    .getByRole("button", { name: "Salvar divisão", exact: true })
    .click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
  expect(
    (await read()).expenses.find(
      (item: { entryId: string | null }) => item.entryId === linked.entry.id,
    ),
  ).toMatchObject({ method: "proportion", myShare: "33.34" });
  expect(
    (
      await post("/api/sharing/obligations", {
        requestId: randomUUID(),
        debtor: "Pessoa sintética de valor extremo",
        creditor: "__me__",
        amount: "999999999999.99",
        date: "2026-11-04",
        description: "Valor extremo inteiramente sintético",
      })
    ).ok(),
  ).toBe(true);
  const completedResponse = await post("/api/sharing/obligations", {
    requestId: randomUUID(),
    debtor: "Pessoa sintética quitada",
    creditor: "__me__",
    amount: "10.00",
    date: "2026-11-04",
    description: "Valor sintético já quitado",
  });
  expect(completedResponse.ok()).toBe(true);
  const completed = (await completedResponse.json()).obligation;
  expect(
    (
      await post(`/api/sharing/${completed.id}/settle`, {
        requestId: randomUUID(),
        person: completed.debtor,
        amount: "10.00",
        date: "2026-11-04",
        accountId: account.id,
      })
    ).ok(),
  ).toBe(true);
  await mkdir(resolve("test-results/sharing"), { recursive: true });
  for (const [locale, theme, width, height] of [
    ["pt-BR", "light", 390, 844],
    ["en", "dark", 1440, 1000],
    ["en", "light", 768, 900],
    ["pt-BR", "dark", 320, 568],
  ] as const) {
    await context.addCookies([
      { name: "vintilha-locale", value: locale, url: origin },
    ]);
    await page.evaluate(
      (value) => localStorage.setItem("vintilha-theme", value),
      theme,
    );
    await page.setViewportSize({ width, height });
    const pt = locale === "pt-BR";
    const audit = async (name: string) => {
      await expect(page.locator("html")).toHaveClass(new RegExp(theme));
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name,
      ).toBe(true);
      expect(
        await page
          .locator("main dd")
          .evaluateAll((elements) =>
            elements.every(
              (element) => element.scrollWidth <= element.clientWidth + 1,
            ),
          ),
        `${name}: financial values must fit their columns`,
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
            .analyze()
        ).violations,
        name,
      ).toEqual([]);
      const path = resolve(
        `test-results/sharing/${name}-${locale}-${theme}-${width}.png`,
      );
      const surface = page.getByRole("dialog");
      if (await surface.count()) await surface.screenshot({ path });
      else await page.screenshot({ path, fullPage: true });
    };
    await page.goto(`${origin}/app/sharing`);
    await audit("collection");
    const trigger = page.getByRole("button", {
      name: pt ? "Novo acerto" : "New settlement",
      exact: true,
    });
    await trigger.click();
    await audit("form-chooser");
    for (const kind of ["split", "obligation"] as const) {
      dialog = page.getByRole("dialog");
      await dialog
        .getByRole("button", {
          name:
            kind === "split"
              ? pt
                ? "Dividir uma despesa"
                : "Split an expense"
              : pt
                ? "Registrar um valor entre pessoas"
                : "Record an amount between people",
          exact: true,
        })
        .click();
      if (kind === "obligation") {
        await dialog
          .locator("form:visible")
          .getByLabel(pt ? "Quem te deve?" : "Who owes you?", { exact: true })
          .fill(
            "Pessoa sintética com nome longo para testar o formulário em todas as larguras",
          );
        await dialog
          .locator("form:visible")
          .getByLabel(pt ? "Valor" : "Amount", { exact: true })
          .fill("999999999999.99");
      }
      await audit(`form-${kind}`);
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      expect(
        await dialog.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      // Regression: sr-only content used to overflow the dialog itself and scroll its header away.
      expect(
        await dialog.evaluate((element) => ({
          scrollTop: element.scrollTop,
          overflow: element.scrollHeight - element.clientHeight,
        })),
        `${kind} at ${width}: the dialog itself must not scroll`,
      ).toEqual({ scrollTop: 0, overflow: 0 });
      await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 });
      if (kind === "split") {
        const form = dialog.locator("form:visible");
        const firstRow = await form.locator("li").first().boundingBox();
        expect(firstRow!.height, "participant row wraps").toBeLessThanOrEqual(
          60,
        );
        const methods = await form.getByRole("radiogroup").boundingBox();
        expect(methods!.height, "share methods wrap").toBeLessThanOrEqual(52);
      }
      if (kind === "split") {
        // The tightest layout: value fields, a removable person and a long name.
        const form = dialog.locator("form:visible");
        await form
          .getByRole("radio", {
            name: pt ? "Proporção" : "Proportion",
            exact: true,
          })
          .press("Space");
        await form
          .getByRole("button", {
            name: pt ? "Adicionar pessoa" : "Add person",
            exact: true,
          })
          .click();
        await form
          .getByLabel(pt ? "Nome da pessoa 1" : "Name of person 1", {
            exact: true,
          })
          .fill("Pessoa sintética com nome longo para testar o layout");
        await form
          .getByLabel(pt ? "Total" : "Total", { exact: true })
          .fill("100000");
        await audit("form-split-proportion");
        expect(
          await dialog.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
          ),
        ).toBe(true);
      }
      await dialog
        .getByRole("button", {
          name: pt ? "Trocar tipo" : "Change type",
          exact: true,
        })
        .click();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await page.goto(`${origin}/app/sharing/${incoming.id}`);
    await audit("detail-obligation");
    await page
      .getByRole("button", {
        name: pt ? "Registrar acerto" : "Settle up",
        exact: true,
      })
      .click();
    await audit("form-payment");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.goto(`${origin}/app/sharing/${state.expenses[0].id}`);
    await audit("detail-split");
  }
  const touchContext = await context.browser()!.newContext({
    storageState: await context.storageState(),
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const touchPage = await touchContext.newPage();
    await touchPage.goto(`${origin}/app/sharing`);
    const trigger = touchPage.getByRole("button", {
      name: "Novo acerto",
      exact: true,
    });
    expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await trigger.tap();
    const surface = touchPage.getByRole("dialog");
    const choice = surface.getByRole("button", {
      name: "Registrar um valor entre pessoas",
      exact: true,
    });
    expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await choice.tap();
    await surface
      .locator("form:visible")
      .getByLabel("Quem te deve?", { exact: true })
      .fill("Pessoa sintética pelo toque");
    const payDirection = surface.getByText("Vou pagar", { exact: true });
    expect((await payDirection.boundingBox())!.height).toBeGreaterThanOrEqual(
      44,
    );
    await payDirection.tap();
    await expect(
      surface
        .locator("form:visible")
        .getByLabel("A quem você deve?", { exact: true }),
    ).toHaveValue("Pessoa sintética pelo toque");
    await surface.screenshot({
      path: resolve("test-results/sharing/form-obligation-touch-390.png"),
    });
    await surface.getByRole("button", { name: "Fechar", exact: true }).tap();
    await expect(surface).toHaveCount(0);
  } finally {
    await touchContext.close();
  }
  expect(errors).toEqual([]);
}
