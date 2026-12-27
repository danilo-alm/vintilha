import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetDetailClient } from "@/modules/investments/components/asset-detail-client";
import { EntityStore } from "@/lib/entity-store";
import pt from "@/messages/pt-BR.json";
import { syntheticPortfolio } from "./entities";
import {
  jsonResponse,
  navigation,
  renderUi,
  serveEntities,
  type Locale,
} from "./render";

beforeEach(() => {
  navigation.reset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Collections = Record<string, unknown[]>;
const id = (n: number) =>
  `0b0b0b0b-0b0b-4b0b-8b0b-${String(n).padStart(12, "0")}`;
const income = (n: number, assetId: string, over = {}) => ({
  id: id(n),
  version: 1,
  assetId,
  accountId: null,
  kind: "yield",
  status: "received",
  date: `2026-0${n}-15`,
  entryMode: "per-unit",
  total: null,
  unitValue: `0.8${n}`,
  gross: false,
  eligibleQuantity: "10",
  quantityBasis: "declared",
  rightsDate: null,
  note: "",
  ledgerEntryId: null,
  ...over,
});

async function show(
  change: (collections: Collections, assetId: string) => void = () => {},
  options: { locale?: Locale; hidden?: boolean } = {},
) {
  const { assetId, accountId, collections } = syntheticPortfolio();
  Object.assign(collections["accounts.accounts"]![0] as object, {
    type: "investment",
  });
  change(collections, assetId);
  const fetch = serveEntities(collections);
  renderUi(
    <AssetDetailClient
      id={assetId}
      market={{ configured: false, source: "synthetic-market" }}
      skeleton={<div role="status" />}
    />,
    { entityStore: new EntityStore(), toaster: true, ...options },
  );
  await screen.findByRole("heading", { name: "Ativo sintético" });
  return { fetch, assetId, accountId, collections };
}
const region = (name: string) => screen.getByRole("region", { name });

describe("the asset's position", () => {
  it("keeps the average price in sight and folds the cost and the realized result", async () => {
    await show();
    const position = region("Valor de mercado");
    const summary = within(position).getByText("Detalhes");
    const details = summary.closest("details")!;
    expect(details).not.toHaveAttribute("open");
    expect(details).not.toContainElement(
      within(position).getByText("Preço médio"),
    );
    expect(details).toContainElement(
      within(position).getByText(pt.Investments.knownCost),
    );
    expect(details).toContainElement(
      within(position).getByText("Resultado realizado"),
    );
    await userEvent.click(summary);
    expect(details).toHaveAttribute("open");
  });

  it("archives and restores from the end of the page, not from its header", async () => {
    const { fetch, assetId } = await show();
    const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
    expect(
      within(header).queryByRole("button", { name: "Arquivar" }),
    ).toBeNull();
    expect(screen.getByText("Sai da lista, sem apagar nada")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Arquivar" }));
    const [, init] = fetch.mock.calls.find(([url]) =>
      String(url).endsWith(`/assets/${assetId}`),
    )!;
    expect(JSON.parse(String(init!.body))).toMatchObject({
      action: "archive",
      archived: true,
    });
  });

  it("marks an archived asset and offers its return", async () => {
    await show((collections) => {
      Object.assign(collections["investments.assets"]![0] as object, {
        archived: true,
      });
    });
    expect(screen.getByText("Arquivado")).toBeVisible();
    expect(screen.getByRole("button", { name: "Restaurar" })).toBeVisible();
  });
});

describe("records with nothing yet", () => {
  it("share one card, each with its next step", async () => {
    await show((collections) => {
      Object.assign(collections["investments.assets"]![0] as object, {
        ticker: null,
      });
    });
    const market = region("Preço de mercado");
    const position = region("Posição informada");
    const events = region("Eventos do ativo");
    expect(position.parentElement).toBe(market.parentElement);
    expect(events.parentElement).toBe(market.parentElement);
    expect(position).toHaveTextContent("Nenhuma quantidade informada.");
    await userEvent.click(
      within(events).getByRole("button", { name: "Registrar evento" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Registrar evento" }),
    ).toBeVisible();
  });

  it("gives a kind of record its own block once it has one", async () => {
    await show((collections, assetId) => {
      collections["investments.events"] = [
        {
          id: id(1),
          assetId,
          type: "split",
          date: "2026-11-05",
          factorFrom: "1",
          factorTo: "2",
          note: "",
        },
      ];
    });
    const events = region("Eventos do ativo");
    expect(events).toHaveTextContent("1 vira 2");
    expect(within(events).getByRole("listitem")).toBeVisible();
    // The kinds that are still empty stay together in their card.
    expect(region("Posição informada").parentElement).toBe(
      region("Preço de mercado").parentElement,
    );
    expect(events.parentElement).not.toBe(
      region("Posição informada").parentElement,
    );
  });
});

describe("operations", () => {
  it("open from the line, where they are changed or deleted", async () => {
    await show((collections) => {
      Object.assign(collections["investments.operations"]![0] as object, {
        note: "Nota sintética",
        cashEntryId: id(9),
      });
    });
    const operations = region("Operações");
    expect(operations).not.toHaveTextContent("Nota sintética");
    expect(
      within(operations).queryByRole("button", { name: /Editar|Apagar/u }),
    ).toBeNull();
    const line = within(operations).getByRole("button", {
      name: /^Compra 10 R\$\s123,456 pago R\$\s1\.234,56 3 de nov\. · Conta sintética$/u,
    });
    await userEvent.click(line);
    const dialog = screen.getByRole("dialog", { name: /^Editar operação/u });
    expect(dialog).toHaveTextContent("Nota sintética");
    expect(
      within(dialog).getByRole("link", { name: "Transferência" }),
    ).toHaveAttribute("href", `/app/transactions/${id(9)}`);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Fechar" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /^Editar/u })).toBeNull(),
    );
    expect(line).toHaveFocus();
  });

  it("closes the details and frees the page after the operation is deleted", async () => {
    const { fetch, collections } = await show();
    const operation = collections["investments.operations"]![0] as {
      id: string;
    };
    const serve = fetch.getMockImplementation()!;
    fetch.mockImplementation(async (input, init) =>
      init?.method === "DELETE"
        ? jsonResponse({
            sync: {
              cursor: 2,
              changes: [
                {
                  collection: "investments.operations",
                  id: operation.id,
                  version: 2,
                  op: "delete",
                },
              ],
            },
          })
        : serve(input, init),
    );
    await userEvent.click(
      within(region("Operações")).getByRole("button", { name: /^Compra/u }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Apagar operação" }),
    );
    const confirm = screen.getByRole("dialog", { name: /^Apagar operação/u });
    await userEvent.click(
      within(confirm).getByRole("button", { name: "Apagar" }),
    );
    await waitFor(() =>
      expect(document.querySelector("dialog[open]")).toBeNull(),
    );
    expect(document.body.style.overflow).toBe("");
    expect(await screen.findByText("Apagado.")).toBeVisible();
    await waitFor(() =>
      expect(within(region("Operações")).queryByRole("listitem")).toBeNull(),
    );
    expect(region("Operações").parentElement).toHaveFocus();
  });
});

describe("quotes", () => {
  it("are one line with the latest, which opens the list and each quote", async () => {
    await show((collections) => {
      const [first] = collections["investments.quotes"] as object[];
      collections["investments.quotes"] = [
        first!,
        { ...first, id: id(2), date: "2026-11-06", price: "130" },
      ];
    });
    const quotes = region("Cotações");
    expect(quotes).toHaveTextContent(/R\$\s130,00 em 6 de nov\./u);
    expect(within(quotes).queryByRole("listitem")).toBeNull();
    const toggle = within(quotes).getByRole("button", { name: "Cotações 2" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(quotes).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(
      within(quotes).getByRole("button", { name: /^3 de nov\./u }),
    );
    expect(
      screen.getByRole("dialog", { name: /^Editar cotação/u }),
    ).toBeVisible();
  });

  it("say that there is none, with nothing to open", async () => {
    await show((collections) => {
      collections["investments.quotes"] = [];
    });
    const quotes = region("Cotações");
    expect(quotes).toHaveTextContent(
      "Você ainda não registrou cotações para este ativo.",
    );
    expect(
      within(quotes).queryByRole("button", { name: /^Cotações/u }),
    ).toBeNull();
    expect(
      within(quotes).getByRole("button", { name: "Adicionar cotação" }),
    ).toBeEnabled();
  });
});

describe("income", () => {
  it("shows the three latest, the others on request, and the rest of each in its details", async () => {
    await show((collections, assetId) => {
      collections["investments.incomes"] = [1, 2, 3, 4, 5].map((n) =>
        income(n, assetId, n === 5 ? { ledgerEntryId: id(8) } : {}),
      );
    });
    const incomes = region("Proventos");
    const more = within(incomes).getByText("Ver mais 2 proventos");
    const rest = more.closest("details")!;
    expect(rest).not.toHaveAttribute("open");
    expect(within(rest).getAllByText("Rendimento")).toHaveLength(2);
    expect(incomes).not.toHaveTextContent("Quantidade que deu direito");
    await userEvent.click(
      within(incomes).getByRole("button", { name: /^Rendimento .*15 de mai/u }),
    );
    const dialog = screen.getByRole("dialog", { name: /^Editar provento/u });
    expect(dialog).toHaveTextContent(
      /líquido · Por unidade: R\$\s0,85 · Quantidade que deu direito: 10 \(informada por você\)/u,
    );
    expect(
      within(dialog).getByRole("link", {
        name: "Crédito vinculado no extrato",
      }),
    ).toHaveAttribute("href", `/app/transactions/${id(8)}`);
  });

  it("opens the older ones by itself when one of them needs review", async () => {
    await show((collections, assetId) => {
      collections["investments.incomes"] = [1, 2, 3, 4, 5].map((n) =>
        income(n, assetId, n === 1 ? { rightsDate: "2026-01-10" } : {}),
      );
      collections["investments.declarations"] = [
        {
          id: id(7),
          version: 1,
          assetId,
          accountId: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
          effectiveDate: "2026-01-02",
          quantity: "40",
          costTotal: null,
          cause: "initial",
          note: "",
          registeredAt: "2026-01-02T12:00:00.000Z",
        },
      ];
    });
    expect(
      screen.getByText("Ver mais 2 proventos").closest("details"),
    ).toHaveAttribute("open");
  });
});

it("hides the amounts of every line and of its details in privacy mode", async () => {
  await show(
    (collections, assetId) => {
      collections["investments.incomes"] = [income(5, assetId)];
    },
    { hidden: true },
  );
  await userEvent.click(
    screen.getByRole("button", { name: /^Cotações/u, expanded: false }),
  );
  await userEvent.click(
    within(region("Proventos")).getByRole("button", { name: /^Rendimento/u }),
  );
  expect(document.body.textContent).not.toMatch(/123,46|1\.234,56|0,85|8,50/u);
});
