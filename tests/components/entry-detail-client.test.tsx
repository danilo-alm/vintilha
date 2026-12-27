import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { EntryDetailClient } from "@/modules/transactions/components/entry-detail-client";
import { EntityStore } from "@/lib/entity-store";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { syntheticAccount, syntheticEntries } from "./entities";
import { renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const accountId = "00000000-0000-4000-8000-000000000001";
const entryId = "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e";
const backQuery = `accountId=${accountId}&fromAccountId=${accountId}&accountView=expense`;
const collections = () => ({
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.entries": syntheticEntries({
    id: entryId,
    accountId,
    amount: "12.50",
    description: "Compra sintética do detalhe",
    payee: "Loja sintética",
  }),
});

it("computes the movement detail from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const props = { id: entryId, backQuery };
  const first = renderUi(<EntryDetailClient {...props} />, {
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética do detalhe" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText(/Loja sintética/u)).toBeInTheDocument();
  expect(screen.getAllByText(/12,50/u).length).toBeGreaterThan(0);
  expect(screen.getByRole("link", { name: "Voltar à conta" })).toHaveAttribute(
    "href",
    `/app/accounts/${accountId}?view=expense`,
  );
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<EntryDetailClient {...props} />, {
    entityStore,
    locale: "pt-BR",
  });
  expect(
    screen.getByRole("heading", { name: "Compra sintética do detalhe" }),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(reads);
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("does not repeat the description under the title that already says it", async () => {
  serveEntities(collections());
  renderUi(<EntryDetailClient id={entryId} backQuery={backQuery} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await screen.findByRole("heading", { name: "Compra sintética do detalhe" });
  expect(screen.getAllByText("Compra sintética do detalhe")).toHaveLength(1);
});

it("tells who was paid, how, and what the statement says", async () => {
  const base = collections();
  const [entry] = base["ledger.entries"];
  const statement = "Transferência enviada pelo Pix|Ana Souza";
  serveEntities({
    ...base,
    "ledger.entries": [
      {
        ...entry!,
        description: "Ana Souza",
        payee: "Ana Souza",
        origin: {
          ...entry!.origin,
          type: "import",
          method: "pix",
          original: { ...entry!.origin.original, description: statement },
        },
      },
    ],
  });
  renderUi(<EntryDetailClient id={entryId} backQuery={backQuery} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await screen.findByRole("heading", { name: "Ana Souza" });
  expect(screen.getByText("Pix")).toBeVisible();
  // Behind the help button, like the original name of a payee.
  expect(screen.getByText(`No extrato: ${statement}`)).toBeInTheDocument();
});

it("hides the amount in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<EntryDetailClient id={entryId} backQuery={backQuery} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Compra sintética do detalhe" }),
    ).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/12,50/u);
});

it("retries transient failures in English and says when a movement is not in the space", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(
    <EntryDetailClient
      id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b"
      backQuery={backQuery}
    />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The transaction did not load",
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This transaction does not exist here.",
    ),
  );
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
});

it("leads from the category and the tags to their other records", async () => {
  const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
  const tag = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0e";
  const base = collections();
  const [entry] = base["ledger.entries"];
  const label = { version: 1, icon: null, parentId: null, archived: false };
  serveEntities({
    ...base,
    "ledger.labels": [
      { ...label, id: category, name: "Mercado sintético", type: "category" },
      { ...label, id: tag, name: "Viagem sintética", type: "tag" },
    ],
    "ledger.entries": [{ ...entry!, categoryId: category, tagIds: [tag] }],
  });
  const view = renderUi(
    <EntryDetailClient id={entryId} backQuery={backQuery} />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  expect(
    await screen.findByRole("link", { name: "Mercado sintético" }),
  ).toHaveAttribute("href", `/app/transactions?categoryId=${category}`);
  expect(
    screen.getByRole("link", { name: "Viagem sintética" }),
  ).toHaveAttribute("href", `/app/transactions?tagId=${tag}`);
  view.unmount();
  serveEntities(base);
  renderUi(<EntryDetailClient id={entryId} backQuery={backQuery} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(
    await screen.findByRole("link", { name: "Sem categoria" }),
  ).toHaveAttribute(
    "href",
    `/app/transactions?categoryId=${uncategorizedCategory}`,
  );
});

it("names the month of the statement that a payment settled", async () => {
  const base = collections();
  serveEntities({
    ...base,
    "ledger.entries": base["ledger.entries"].map((entry) => ({
      ...entry,
      cardPayment: { cardId: "c0", cycle: "2026-10" },
    })),
  });
  renderUi(<EntryDetailClient id={entryId} backQuery={backQuery} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  expect(
    await screen.findByRole("link", { name: "Ver fatura de outubro" }),
  ).toHaveAttribute("href", "/app/cards/c0?invoice=2026-10");
});
