import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  api,
  applyDisplay,
  displayName,
  e2e,
  expectAccessible,
  expectNoOverflow,
  signedIn,
  ui,
  setupBrowser,
  type Display,
} from "./support/harness";
import { seedAccount, seedEntry } from "./support/seed";

setupBrowser();

const displays: Display[] = [
  { locale: "en", theme: "dark", width: 1440 },
  { locale: "en", theme: "light", width: 768 },
  { locale: "pt-BR", theme: "light", width: 360 },
];

// Real creation and editing, nested modal focus and parent selection across screen sizes.
describe("organization", () => {
  it.each(displays.map((display) => [displayName(display), display] as const))(
    "manages categories and tags (%s)",
    async (_, display) => {
      const { origin } = e2e();
      const { locale, theme, width } = display;
      const { context, page } = await signedIn();
      await applyDisplay(context, page, display);
      const pt = locale === "pt-BR";
      const copy = {
        newCategory: pt ? "Nova categoria" : "New category",
        createCategory: pt ? "Salvar categoria" : "Save category",
        editCategory: pt ? "Editar categoria" : "Edit category",
        newTag: pt ? "Nova tag" : "New tag",
        createTag: pt ? "Salvar tag" : "Save tag",
        editTag: pt ? "Editar tag" : "Edit tag",
        name: pt ? "Nome" : "Name",
        chooseIcon: pt ? "Escolha um ícone" : "Choose an icon",
        travel: pt ? "Viagem" : "Travel",
        work: pt ? "Trabalho" : "Work",
        parent: pt
          ? "Categoria superior (opcional)"
          : "Parent category (optional)",
        save: pt ? "Salvar alterações" : "Save changes",
        search: pt ? "Buscar por nome" : "Search by name",
        clear: pt ? "Limpar busca" : "Clear search",
      };
      await page.goto(`${origin}/app/organization`);
      const newCategory = page
        .getByRole("button", { name: copy.newCategory, exact: true })
        .first();
      await newCategory.click();
      let editor = page.getByRole("dialog", {
        name: copy.newCategory,
        exact: true,
      });
      await ui(editor.getByLabel(copy.name, { exact: true })).toBeFocused();
      const bounds = await editor.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      if (width < 640) expect(bounds!.y + bounds!.height).toBeCloseTo(900, 0);
      await editor
        .getByRole("button", { name: new RegExp(`^${copy.chooseIcon}:`) })
        .click();
      const picker = page.getByRole("dialog", {
        name: copy.chooseIcon,
        exact: true,
      });
      const iconBounds = await picker.boundingBox();
      expect(iconBounds!.x).toBeGreaterThanOrEqual(0);
      expect(iconBounds!.x + iconBounds!.width).toBeLessThanOrEqual(width);
      expect(iconBounds!.x + iconBounds!.width / 2).toBeCloseTo(width / 2, 0);
      await expectAccessible(page);
      await mkdir(resolve("test-results/e2e"), { recursive: true });
      await page.screenshot({
        path: resolve(
          `test-results/e2e/label-icon-picker-${locale}-${theme}-${width}.png`,
        ),
      });
      await picker
        .getByRole("button", { name: copy.travel, exact: true })
        .click();
      await ui(editor.getByLabel(copy.name, { exact: true })).toHaveValue(
        copy.travel,
      );
      const categoryName = `Casa sintética ${locale}`;
      await editor.getByLabel(copy.name, { exact: true }).fill(categoryName);
      await editor
        .getByRole("button", { name: new RegExp(`^${copy.chooseIcon}:`) })
        .click();
      await picker
        .getByRole("button", { name: copy.work, exact: true })
        .click();
      await ui(editor.getByLabel(copy.name, { exact: true })).toHaveValue(
        categoryName,
      );
      await editor
        .getByRole("button", { name: new RegExp(`^${copy.chooseIcon}:`) })
        .click();
      await page.keyboard.press("Escape");
      await ui(editor).toBeVisible();
      await ui(picker).toHaveCount(0);
      await ui(
        editor.getByRole("button", {
          name: new RegExp(`^${copy.chooseIcon}:`),
        }),
      ).toBeFocused();
      await editor
        .getByRole("button", { name: copy.createCategory, exact: true })
        .click();
      const categoryButton = page.getByRole("button", {
        name: `${copy.editCategory}: ${categoryName}`,
        exact: true,
      });
      await ui(categoryButton).toBeVisible();

      await newCategory.click();
      editor = page.getByRole("dialog", {
        name: copy.newCategory,
        exact: true,
      });
      const childName = `Mercado sintético ${locale}`;
      await editor.getByLabel(copy.name, { exact: true }).fill(childName);
      await editor.getByLabel(copy.parent, { exact: true }).click();
      await page
        .getByRole("option", { name: categoryName, exact: true })
        .click();
      await editor
        .getByRole("button", { name: copy.createCategory, exact: true })
        .click();
      await ui(
        page.getByRole("listitem").filter({ hasText: childName }),
      ).toContainText(categoryName);
      await categoryButton.click();
      editor = page.getByRole("dialog", {
        name: copy.editCategory,
        exact: true,
      });
      await editor.getByLabel(copy.parent, { exact: true }).click();
      await ui(
        page.getByRole("option", { name: childName, exact: true }),
      ).toHaveCount(0);
      await ui(
        page.getByRole("option", { name: categoryName, exact: true }),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await ui(editor).toHaveCount(0);
      await ui(categoryButton).toBeFocused();

      // Tabs support arrows; the tag editor omits category-only fields.
      await page.getByRole("tab", { name: /^(Categorias|Categories)/ }).focus();
      await page.keyboard.press("ArrowRight");
      await ui(page.getByRole("tab", { name: /^Tags/ })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page
        .getByRole("button", { name: copy.newTag, exact: true })
        .first()
        .click();
      editor = page.getByRole("dialog", { name: copy.newTag, exact: true });
      await ui(editor.getByRole("combobox")).toHaveCount(0);
      const tagName = `Férias sintéticas ${locale}`;
      await editor.getByLabel(copy.name, { exact: true }).fill(tagName);
      await expectAccessible(page);
      await editor
        .getByRole("button", { name: copy.createTag, exact: true })
        .click();
      const tagButton = page.getByRole("button", {
        name: `${copy.editTag}: ${tagName}`,
        exact: true,
      });
      await ui(tagButton).toBeVisible();
      await page
        .getByRole("searchbox", { name: copy.search })
        .fill(`ferias sinteticas ${locale}`);
      await ui(tagButton).toBeVisible();
      await tagButton.click();
      editor = page.getByRole("dialog", { name: copy.editTag, exact: true });
      await editor
        .getByLabel(copy.name, { exact: true })
        .fill(`${tagName} revisadas`);
      await editor
        .getByRole("button", { name: copy.save, exact: true })
        .click();
      await ui(
        page.getByRole("button", {
          name: `${copy.editTag}: ${tagName} revisadas`,
          exact: true,
        }),
      ).toBeVisible();
      await page.reload();
      await page.getByRole("tab", { name: /^Tags/ }).click();
      await ui(
        page.getByRole("button", {
          name: `${copy.editTag}: ${tagName} revisadas`,
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole("searchbox", { name: copy.search })
        .fill("busca sem correspondência sintética");
      await ui(
        page.getByRole("button", { name: copy.clear, exact: true }),
      ).toHaveCount(2);
      await expectNoOverflow(page);
    },
  );

  it("shows a group with everything inside it, on every screen size", async () => {
    const { origin } = e2e();
    const { context, page } = await signedIn();
    const account = await seedAccount(context);
    const { labels } = (await api(context).post(
      "/api/ledger/labels/starter",
      { locale: "pt-BR" },
      201,
    )) as { labels: { id: string; name: string }[] };
    const idOf = (name: string) =>
      labels.find((label) => label.name === name)!.id;
    await seedEntry(context, account.id, {
      description: "Teclado sintético",
      categoryId: idOf("Eletrônicos"),
    });
    for (const { width } of displays) {
      const display: Display = { locale: "pt-BR", theme: "light", width };
      await applyDisplay(context, page, display);
      await page.goto(`${origin}/app/organization`);
      await ui(page.getByText("Em Compras").first()).toBeVisible();
      await expectNoOverflow(page);
    }
    await page.goto(`${origin}/app/transactions?categoryId=${idOf("Compras")}`);
    await ui(page.getByText("Teclado sintético").first()).toBeVisible();
    await page.goto(`${origin}/app/transactions?categoryId=${idOf("Moradia")}`);
    await ui(page.getByText("Teclado sintético")).toHaveCount(0);
  });
});
