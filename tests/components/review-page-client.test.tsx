import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { ReviewPageClient } from "@/modules/review/components/review-page-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount, syntheticEntries } from "./entities";
import { renderUi, sentBody, serveEntities, stubFetch } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-11T15:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const accountId = "00000000-0000-4000-8000-000000000001";
const collections = () => ({
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.entries": syntheticEntries(
    {
      accountId,
      amount: "12.50",
      description: "Compra sem categoria sintética",
    },
    {
      accountId,
      amount: "30.00",
      date: "2026-11-05",
      description: "Mercado sem categoria sintético",
    },
  ),
});

it("lists what needs a decision from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const first = renderUi(
    <ReviewPageClient requestedType={null} skeleton={skeleton} />,
    { entityStore, locale: "en" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Uncategorized · 2" }),
    ).toBeVisible(),
  );
  expect(screen.getByText("Compra sem categoria sintética")).toBeVisible();
  expect(screen.getByRole("link", { name: "All · 2" })).toHaveAttribute(
    "href",
    "/app/review",
  );
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore,
    locale: "en",
  });
  expect(
    screen.getByRole("heading", { name: "Uncategorized · 2" }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("shows the filtered empty state for a type with nothing to review", async () => {
  serveEntities(collections());
  renderUi(
    <ReviewPageClient requestedType="transfer-match" skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByText(en.Review.emptyFiltered)).toBeVisible(),
  );
  expect(screen.getByRole("link", { name: en.Review.showAll })).toHaveAttribute(
    "href",
    "/app/review",
  );
});

it("hides amounts in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(screen.getByText("Compra sem categoria sintética")).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/12,50|30,00/u);
});

it("says there is nothing to review in an empty space", async () => {
  serveEntities({});
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByText(en.Review.emptyTitle)).toBeVisible(),
  );
});

it("shows an error instead of the queue and retries", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(<ReviewPageClient requestedType={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Review.loadError),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.Review.retry }));
  await waitFor(() =>
    expect(screen.getByText("Compra sem categoria sintética")).toBeVisible(),
  );
});

it("marks the copy, deletes exactly that one and offers to undo", async () => {
  const twice = {
    accountId,
    amount: "45.90",
    description: "Farmácia sintética",
  };
  const [bank, typed] = syntheticEntries(
    { ...twice, id: "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a" },
    { ...twice, id: "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b" },
  );
  bank!.origin.type = "import";
  serveEntities({
    ...collections(),
    "ledger.entries": [bank!, typed!],
  });
  renderUi(
    <ReviewPageClient requestedType="possible-duplicate" skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "pt-BR", toaster: true },
  );
  const remove = await screen.findByRole("button", { name: "Apagar cópia" });
  expect(remove).toHaveAccessibleDescription(/Cópia · Manual/u);
  expect(screen.getAllByText("Cópia")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Manter ambos" })).toBeVisible();
  const writes = stubFetch(new Response(JSON.stringify({ id: typed!.id })));
  fireEvent.click(remove);
  expect(await screen.findByRole("button", { name: "Desfazer" })).toBeVisible();
  expect(writes.mock.calls[0]![0]).toBe(`/api/ledger/entries/${typed!.id}`);
  expect(sentBody(writes)).toEqual({ version: 1 });
});

it("never offers to delete a charge the bank sent twice", async () => {
  const entries = syntheticEntries(
    { accountId, amount: "45.90", description: "Farmácia sintética" },
    { accountId, amount: "45.90", description: "Farmácia sintética" },
  );
  for (const [index, entry] of entries.entries())
    Object.assign(entry.origin, {
      type: "import",
      externalId: `linha-${index}`,
    });
  serveEntities({ ...collections(), "ledger.entries": entries });
  renderUi(
    <ReviewPageClient requestedType="possible-duplicate" skeleton={skeleton} />,
    { entityStore: new EntityStore(), locale: "pt-BR" },
  );
  expect(
    await screen.findByRole("button", { name: "Manter ambos" }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Apagar cópia" })).toBeNull();
});

const repeated = () => ({
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.entries": syntheticEntries(
    ...["2026-08-05", "2026-09-05", "2026-10-06"].map((date) => ({
      accountId,
      amount: "39.90",
      date,
      description: "Assinatura sintética",
    })),
  ),
});
const showRepeated = async () => {
  serveEntities(repeated());
  renderUi(
    <ReviewPageClient
      requestedType="recurrence-suggestion"
      skeleton={skeleton}
    />,
    { entityStore: new EntityStore(), locale: "pt-BR", toaster: true },
  );
  expect(
    await screen.findByRole("heading", { name: "Assinatura sintética" }),
  ).toBeVisible();
};

it("creates the suggested recurrence with what the history already answers", async () => {
  await showRepeated();
  expect(screen.getByText("3 vezes, perto do dia 6")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Criar recorrência" }));
  const dialog = await screen.findByRole("dialog", {
    name: "Nova recorrência",
  });
  const writes = stubFetch(new Response(JSON.stringify({}), { status: 201 }));
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Criar recorrência" }),
  );
  await waitFor(() => expect(writes).toHaveBeenCalled());
  expect(writes.mock.calls[0]![0]).toBe("/api/planning/recurrences");
  expect(sentBody(writes)).toMatchObject({
    name: "Assinatura sintética",
    kind: "expense",
    amount: "39.90",
    amountType: "estimated",
    unit: "month",
    interval: 1,
    startDate: "2026-10-06",
    accountId,
  });
});

it("dismisses the suggested recurrence where the planning keeps it", async () => {
  await showRepeated();
  const writes = stubFetch(new Response(JSON.stringify({})));
  fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
  await waitFor(() => expect(writes).toHaveBeenCalled());
  expect(writes.mock.calls[0]![0]).toBe("/api/planning/suggestions");
  expect(sentBody(writes)).toEqual({
    key: `expense|${accountId}|assinatura sintetica`,
    signature: "39.90|6|3",
  });
});

it("shows a possible recurrence in the currency of its account", async () => {
  serveEntities({
    "accounts.accounts": [
      { ...syntheticAccount(accountId, "Conta em dólar"), currency: "USD" },
    ],
    "ledger.entries": syntheticEntries(
      ...["2026-08-05", "2026-09-05", "2026-10-06"].map((date) => ({
        accountId,
        amount: "39.90",
        currency: "USD" as const,
        date,
        description: "Assinatura sintética",
      })),
    ),
  });
  renderUi(
    <ReviewPageClient
      requestedType="recurrence-suggestion"
      skeleton={skeleton}
    />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  expect(await screen.findByText("Assinatura sintética")).toBeVisible();
  expect(screen.getByText("$39.90")).toBeVisible();
  // Series are kept in reais: creating this one would record dollars as reais.
  expect(
    screen.queryByRole("button", { name: "Create recurring item" }),
  ).toBeNull();
  expect(screen.getByRole("button", { name: "Dismiss" })).toBeVisible();
});
