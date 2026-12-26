import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AccountDetailClient } from "@/modules/accounts/components/account-detail-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import {
  syntheticAccount,
  syntheticEntries,
  syntheticPortfolio,
  syntheticReference,
} from "./entities";
import { jsonResponse, Providers, renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const id = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const entryId = "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e";
const collections = () => ({
  "accounts.accounts": [syntheticAccount(id, "Conta sintética")],
  "balances.references": [syntheticReference(id, "100.00")],
  "ledger.labels": [
    {
      id: category,
      version: 1,
      name: "Alimentação sintética",
      type: "category",
      icon: "food",
      parentId: null,
      archived: false,
    },
  ],
  "ledger.entries": syntheticEntries({
    id: entryId,
    accountId: id,
    amount: "12.50",
    description: "Compra sintética",
    payee: "Loja sintética",
    categoryId: category,
  }),
});

it("computes the balance and movements of the account from the synced entities", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const view = renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getAllByText(/87,50/u).length).toBeGreaterThan(0);
  expect(screen.getByRole("link", { name: "Pendentes" })).toHaveAttribute(
    "href",
    `/app/accounts/${id}?view=pending`,
  );
  expect(
    screen.getByRole("link", { name: "Compra sintética" }),
  ).toHaveAttribute(
    "href",
    `/app/transactions/${entryId}?accountId=${id}&fromAccountId=${id}&accountView=all`,
  );
  const reads = fetch.mock.calls.length;
  // Another history view is computed locally.
  view.rerender(
    <Providers entityStore={entityStore} locale="pt-BR">
      <AccountDetailClient id={id} view="pending" />
    </Providers>,
  );
  expect(
    screen.getByRole("heading", { name: "Conta sintética" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(reads);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("offers the earlier opening balance already worked out", async () => {
  const data = collections();
  serveEntities({
    ...data,
    "balances.references": [
      { ...syntheticReference(id, "100.00"), date: "2026-11-11" },
    ],
  });
  renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Contar no saldo" }),
  );
  // R$ 12,50 left before the opening balance of R$ 100,00.
  expect(await screen.findByRole("textbox", { name: /Saldo/u })).toHaveValue(
    "112,50",
  );
  expect(screen.getByText(pt.Balances.calculatedNote)).toBeVisible();
});

it("hides the balance in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/87,50|12,50/u);
});

it("says the account was not found when it is not among the synced entities", async () => {
  serveEntities(collections());
  renderUi(
    <AccountDetailClient
      id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b"
      view="all"
    />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      pt.PersistentAccounts.notFoundNote,
    ),
  );
  expect(
    screen.queryByRole("button", { name: pt.PersistentAccounts.retry }),
  ).toBeNull();
});

it("retries a transient failure in English", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.PersistentAccounts.detailError,
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeInTheDocument(),
  );
});

it("archives in place from the write's answer, without reloading the page or the detail", async () => {
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });
  const fetch = serveEntities(collections());
  const serve = fetch.getMockImplementation()!;
  fetch.mockImplementation(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== "PATCH") return serve(input, init);
      const archived = syntheticAccount(id, "Conta sintética", {
        archived: true,
        version: 2,
      });
      return jsonResponse({
        account: archived,
        sync: {
          cursor: 2,
          changes: [
            {
              collection: "accounts.accounts",
              id,
              version: 2,
              op: "upsert",
              entity: archived,
            },
          ],
        },
      });
    },
  );
  renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Arquivar conta" }),
  );
  expect(
    await screen.findByRole("button", { name: "Restaurar conta" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith(`/api/accounts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "archive", version: 1, archived: true }),
  });
  expect(
    fetch.mock.calls.filter(([input]) =>
      String(input).startsWith("/api/accounts/"),
    ),
  ).toHaveLength(1);
  expect(reload).not.toHaveBeenCalled();
});

/** Answers the archive command as the server does, with the account as it became. */
function serveArchive(data: Record<string, unknown[]>) {
  const fetch = serveEntities(data);
  const serve = fetch.getMockImplementation()!;
  const sent: { version: number; archived: boolean }[] = [];
  fetch.mockImplementation(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method !== "PATCH") return serve(input, init);
      const body = JSON.parse(String(init.body));
      sent.push(body);
      const account = syntheticAccount(id, "Conta sintética", {
        archived: body.archived,
        version: body.version + 1,
      });
      return jsonResponse({
        account,
        sync: {
          cursor: 1 + sent.length,
          changes: [
            {
              collection: "accounts.accounts",
              id,
              version: account.version,
              op: "upsert",
              entity: account,
            },
          ],
        },
      });
    },
  );
  return sent;
}
const open = async () => {
  renderUi(<AccountDetailClient id={id} view="all" />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    toaster: true,
  });
  await screen.findByRole("heading", { name: "Conta sintética" });
};

it("asks a new account only for its opening balance, and offers the first movement once", async () => {
  const data = { "accounts.accounts": collections()["accounts.accounts"] };
  serveEntities(data);
  await open();
  expect(
    screen.getByRole("button", { name: "Informar saldo inicial" }),
  ).toHaveAttribute("data-variant", "default");
  expect(
    screen.getAllByRole("button", { name: "Novo lançamento" }),
  ).toHaveLength(1);
  expect(screen.queryByText("Informar saldo")).toBeNull();
  // Nothing to compare with the bank yet.
  expect(screen.queryByRole("link", { name: "Conciliar conta" })).toBeNull();
});

it("leads with the new movement once the balance is known", async () => {
  const data = collections();
  serveEntities(data);
  await open();
  expect(
    screen.getByRole("button", { name: "Novo lançamento" }),
  ).toHaveAttribute("data-variant", "default");
  expect(
    screen.queryByRole("button", { name: "Informar saldo inicial" }),
  ).toBeNull();
  expect(
    screen.getByRole("link", { name: "Conciliar conta" }),
  ).toBeInTheDocument();
});

it("confirms the archiving and undoes it with the version the archiving produced", async () => {
  const data = collections();
  const sent = serveArchive(data);
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Arquivar conta" }));
  const undo = await screen.findByRole("button", { name: "Desfazer" });
  expect(screen.getByText("Conta arquivada.")).toBeInTheDocument();
  fireEvent.click(undo);
  expect(
    await screen.findByRole("button", { name: "Arquivar conta" }),
  ).toBeInTheDocument();
  expect(sent).toEqual([
    { action: "archive", version: 1, archived: true },
    { action: "archive", version: 2, archived: false },
  ]);
});

it("offers only the restoration while the account is archived", async () => {
  const data = {
    ...collections(),
    "accounts.accounts": [
      syntheticAccount(id, "Conta sintética", { archived: true }),
    ],
  };
  serveEntities(data);
  await open();
  const actions = screen
    .getAllByRole("button")
    .map((button) => button.textContent)
    .filter(Boolean);
  // Besides it, only the filter of the history.
  expect(actions).toEqual(["Restaurar conta", "Todas"]);
  expect(screen.queryByRole("link", { name: "Conciliar conta" })).toBeNull();
});

describe("an investment account", () => {
  const portfolio = (price = true) => {
    const { accountId, collections: base } = syntheticPortfolio();
    return {
      accountId,
      data: {
        ...base,
        "accounts.accounts": [
          syntheticAccount(accountId, "Corretora sintética", {
            type: "investment",
          }),
        ],
        "balances.references": [],
        // The transfer that paid for the shares must not add to what they are worth.
        "ledger.entries": syntheticEntries({
          accountId: "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b",
          destinationAccountId: accountId,
          destinationDate: "2026-11-03",
          kind: "transfer",
          amount: "1234.56",
        }),
        ...(price ? {} : { "investments.quotes": [] }),
      },
    };
  };
  it("is worth the positions it holds, without asking for an opening balance", async () => {
    const { accountId, data } = portfolio();
    serveEntities(data);
    renderUi(<AccountDetailClient id={accountId} view="all" />, {
      entityStore: new EntityStore(),
      locale: "pt-BR",
    });
    await screen.findByRole("heading", { name: "Corretora sintética" });
    expect(document.querySelector("[data-anchor-value]")!.textContent).toMatch(
      /1\.234,56/u,
    );
    expect(
      screen.getByRole("link", { name: /Investimentos na conta/u }),
    ).toHaveAttribute("href", "/app/investments");
    expect(
      screen.queryByRole("button", { name: /saldo inicial/iu }),
    ).toBeNull();
  });
  it("says when a position has no price instead of counting it as zero", async () => {
    const { accountId, data } = portfolio(false);
    serveEntities(data);
    renderUi(<AccountDetailClient id={accountId} view="all" />, {
      entityStore: new EntityStore(),
      locale: "pt-BR",
    });
    expect(
      await screen.findByText(pt.AccountsExtras.positionsPartial),
    ).toBeVisible();
  });
});
