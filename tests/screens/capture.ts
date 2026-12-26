import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { api, applyDisplay, e2e, signedIn } from "../e2e/support/harness";
import { pageUrls, seedEntry, seedFinancialSpace } from "../e2e/support/seed";

/** Parts of the page list, one file each, so they run at the same time. */
export const parts = 4;
const height = 844;
/** What the top and bottom bars leave of a phone, so that slices neither skip nor repeat much. */
const step = 730;
const openers =
  /^(Nov|Adicionar|Editar|Registrar|Importar|Mais|Filtr|Criar|Definir|Conectar|Exportar|Lançamento|Ajust|Gráficos|Selecionar|Convidar|Informar)/u;

async function seed() {
  const { context, page } = await signedIn({
    hasTouch: true,
    isMobile: true,
  });
  const space = await seedFinancialSpace(context);
  const label = async (type: string, name: string) =>
    (
      await api(context).post(
        "/api/ledger/labels",
        { type, name, parentId: null },
        201,
      )
    ).label as { id: string };
  const category = await label(
    "category",
    "Alimentação fora de casa e entrega",
  );
  await label("tag", "Viagem em família");
  const samples = [
    ["Supermercado Horizonte da Vila Sintética", "1234567.89"],
    ["Farmácia", "35.90"],
    ["Aluguel do apartamento", "2150.00"],
    ["Posto", "240.10"],
    ["Escola de idiomas", "489.00"],
    ["Padaria", "18.40"],
  ] as const;
  for (const [index, [description, amount]] of samples.entries())
    await seedEntry(context, space.account.id, {
      description,
      payee: description,
      amount,
      categoryId: index % 2 ? category.id : null,
    });
  return { context, page, space };
}

/** What a picture shows but nobody counts: rows of buttons that leave a blank, small targets, cut texts. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const visible = (element: Element) => {
      const { width, height } = element.getBoundingClientRect();
      return (
        width > 1 &&
        height > 1 &&
        getComputedStyle(element).visibility !== "hidden" &&
        !element.closest(".sr-only,[aria-hidden=true]")
      );
    };
    const name = (element: Element) =>
      (element.getAttribute("aria-label") || element.textContent || "")
        .trim()
        .slice(0, 40);
    const action = "button,a[class*=rounded-control]";
    const unfilled: [string[], number, number][] = [];
    const small: [string, number, number][] = [];
    const cut: string[] = [];
    const dialogs = [...document.querySelectorAll("dialog[open]")];
    for (const root of dialogs.length
      ? dialogs
      : document.querySelectorAll("main")) {
      const rows = new Set<Element>();
      for (const item of root.querySelectorAll(action)) {
        if (!visible(item)) continue;
        const box = item.getBoundingClientRect();
        if (box.height < 40 || box.width < 40)
          small.push([
            name(item),
            Math.round(box.width),
            Math.round(box.height),
          ]);
        const holder = item.parentElement!;
        const row =
          holder.children.length === 1 ? holder.parentElement! : holder;
        if (rows.has(row) || !getComputedStyle(row).display.includes("flex"))
          continue;
        rows.add(row);
        // The button that opens a dialog comes inside a box of its own.
        const items = [...row.children].filter(visible).map((child) => {
          const inside = child.querySelectorAll(action);
          return inside.length === 1 && name(inside[0]!) === name(child)
            ? inside[0]!
            : child;
        });
        if (items.length < 2 || !items.every((child) => child.matches(action)))
          continue;
        // Up to the block that has the width of the content, unless something sits beside the row.
        let block: Element = row;
        while (
          block.parentElement &&
          block.parentElement !== root &&
          [...block.parentElement.children].every(
            (other) =>
              other === block ||
              !visible(other) ||
              other.getBoundingClientRect().bottom <=
                block.getBoundingClientRect().top + 1 ||
              other.getBoundingClientRect().top >=
                block.getBoundingClientRect().bottom - 1,
          ) &&
          block.getBoundingClientRect().width < innerWidth * 0.75
        )
          block = block.parentElement;
        const edges = items.map((child) => child.getBoundingClientRect());
        const used =
          Math.max(...edges.map(({ right }) => right)) -
          Math.min(...edges.map(({ left }) => left));
        const room = block.getBoundingClientRect().width;
        if (used < room * 0.88)
          unfilled.push([items.map(name), Math.round(used), Math.round(room)]);
      }
      for (const element of root.querySelectorAll("*"))
        if (
          !element.children.length &&
          visible(element) &&
          element.scrollWidth > element.clientWidth + 1 &&
          getComputedStyle(element).textOverflow === "ellipsis"
        )
          cut.push(name(element));
    }
    return { unfilled, small, cut };
  });

/**
 * Every page of `pageUrls` as a phone shows it, slice by slice, and what its first buttons open. It
 * checks nothing: the pictures are for whoever reviews the design.
 */
export async function capturePhone(part: number) {
  const out = process.env.VINTILHA_SCREENS_DIR;
  if (!out) throw new Error("Set VINTILHA_SCREENS_DIR to a folder");
  mkdirSync(out, { recursive: true });
  const { context, page, space } = await seed();
  const urls = Object.values(pageUrls(space))
    .flat()
    .filter((_, index) => index % parts === part);
  const file = (text: string) => text.replace(/[^\p{L}\d]+/gu, "_");
  for (const width of [390, 320]) {
    await applyDisplay(context, page, {
      locale: "pt-BR",
      theme: "light",
      width,
      height,
    });
    for (const url of urls) {
      const name = file(
        url.slice(1).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gu, "ID"),
      );
      const visit = async () => {
        await page.goto(e2e().origin + url, { waitUntil: "networkidle" });
        await page.waitForTimeout(350);
      };
      const record = async (opened?: string) =>
        appendFileSync(
          join(out, "medidas.jsonl"),
          `${JSON.stringify({ name, width, opened, ...(await measure(page)) })}\n`,
        );
      await visit();
      const total = await page.evaluate(
        () => document.documentElement.scrollHeight,
      );
      const slices = Math.min(4, Math.max(1, Math.ceil((total - 110) / step)));
      for (let slice = 0; slice < slices; slice += 1) {
        await page.evaluate((top) => window.scrollTo(0, top), slice * step);
        await page.waitForTimeout(120);
        await page.screenshot({
          path: join(out, `${name}-${width}-${slice + 1}.png`),
        });
      }
      await record();
      if (width !== 390) continue;
      const names = await page
        .locator("main button:enabled")
        .evaluateAll((all) =>
          all.map((item) =>
            (item.getAttribute("aria-label") || item.textContent || "").trim(),
          ),
        );
      const chosen = [...new Set(names.filter((text) => openers.test(text)))];
      for (const text of chosen.slice(0, 5)) {
        await visit();
        // A button behind a closed panel, or in a list still changing, is left out of the pictures.
        const opened = await page
          .locator("main button:enabled")
          .nth(names.indexOf(text))
          .click({ timeout: 3000 })
          .then(
            () => true,
            () => false,
          );
        if (!opened) continue;
        await page.waitForTimeout(500);
        await page.screenshot({
          path: join(
            out,
            `${name}-${width}-open-${file(text).slice(0, 30)}.png`,
          ),
        });
        await record(text);
      }
    }
  }
}
