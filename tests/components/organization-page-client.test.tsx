import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { OrganizationPageClient } from "@/modules/transactions/components/organization-page-client";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import { syntheticAccount, syntheticEntries } from "./entities";
import {
  jsonResponse,
  renderUi,
  sentBody,
  serveEntities,
  stubFetch,
} from "./render";

afterEach(() => vi.unstubAllGlobals());

const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);
const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const category = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const collections = {
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.labels": [
    {
      id: category,
      version: 1,
      name: "Mercado sintético",
      type: "category",
      icon: "food",
      parentId: null,
      archived: false,
    },
  ],
  "ledger.entries": syntheticEntries(
    { accountId, amount: "10.00", categoryId: category },
    { accountId, amount: "20.00", categoryId: category },
  ),
};

it("lists categories from the synced entities with how many records use them", async () => {
  const fetch = serveEntities(collections);
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getByText("Mercado sintético")).toBeVisible(),
  );
  expect(document.body.textContent).toMatch(/2 transactions|2 records/u);
  expect(
    screen.getByRole("link", { name: "Mercado sintético" }),
  ).toHaveAttribute("href", `/app/transactions?categoryId=${category}`);
  // Being a main category is the rule, so only a subcategory says what it is.
  expect(screen.queryByText(/Main category/iu)).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Edit category: Mercado sintético" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Edit category" }),
  ).toBeVisible();
  expect(
    fetch.mock.calls.every(([input]) =>
      String(input).startsWith("/api/sync/snapshot"),
    ),
  ).toBe(true);
});

it("retries a failed read", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.LedgerFlow.loadError,
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.LedgerFlow.retry }));
  await waitFor(() =>
    expect(screen.getByText("Mercado sintético")).toBeVisible(),
  );
});

it("offers ready-made categories to someone who has none, in their language", async () => {
  serveEntities({ ...collections, "ledger.labels": [], "ledger.entries": [] });
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
    toaster: true,
  });
  const button = await screen.findByRole("button", {
    name: en.LedgerExtras.starterAdd,
  });
  const spy = stubFetch(jsonResponse({ labels: [] }, 201));
  fireEvent.click(button);
  await waitFor(() =>
    expect(screen.getByText(en.LedgerExtras.starterAdded)).toBeVisible(),
  );
  expect(spy.mock.calls[0]![0]).toBe("/api/ledger/labels/starter");
  expect(sentBody(spy)).toEqual({ locale: "en" });
});

it("gives a new category the icon of its name, until one is chosen, and tells when it repeats", async () => {
  serveEntities(collections);
  renderUi(<OrganizationPageClient skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "Nova categoria" }))[0]!,
  );
  const name = screen.getByLabelText("Nome");
  const icon = () =>
    screen.getByRole("button", { name: /^Escolha um ícone:/u });
  fireEvent.change(name, { target: { value: "Salário" } });
  expect(icon()).toHaveAccessibleName(/Trabalho$/u);
  expect(screen.queryByText(/já usa este ícone/u)).toBeNull();
  fireEvent.change(name, { target: { value: "Restaurantes" } });
  expect(icon()).toHaveAccessibleName(/Alimentação$/u);
  expect(
    screen.getByText("Mercado sintético já usa este ícone."),
  ).toBeVisible();
  fireEvent.click(icon());
  fireEvent.click(screen.getByRole("button", { name: "Presentes" }));
  fireEvent.change(name, { target: { value: "Mercado" } });
  expect(icon()).toHaveAccessibleName(/Presentes$/u);
});
