import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { SharingPageClient } from "@/modules/sharing/components/sharing-page-client";
import {
  createObligation,
  createSplit,
} from "@/modules/sharing/commands/sharing";
import { me, storeSharing } from "@/modules/sharing/domain/sharing";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";
import { syntheticAccount } from "./entities";
import { renderUi, serveEntities } from "./render";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-10T15:00:00Z"));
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
function collections() {
  const state = { expenses: [], obligations: [] };
  const expense = createSplit(state, {
    requestId: "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d",
    entryId: null,
    description: "Divisão sintética",
    date: "2026-11-01",
    total: "40.00",
    method: "equal",
    paidBy: me,
    participants: [
      { person: me, value: null },
      { person: "Pessoa sintética", value: null },
    ],
  });
  const obligation = createObligation(state, {
    requestId: "0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e",
    description: "Empréstimo sintético",
    date: "2026-11-02",
    amount: "15.50",
    debtor: me,
    creditor: "Credor sintético",
  });
  return {
    "accounts.accounts": [
      syntheticAccount(
        "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
        "Conta sintética",
      ),
    ],
    // Stored as the server syncs them: settlement amounts kept apart.
    "sharing.expenses": [storeSharing(expense)],
    "sharing.obligations": [storeSharing(obligation)],
  };
}

it("computes balances and lists from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const first = renderUi(
    <SharingPageClient requestedPerson={null} skeleton={skeleton} />,
    { entityStore, locale: "pt-BR" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { level: 1, name: pt.Sharing.title }),
    ).toBeVisible(),
  );
  expect(
    screen.getByRole("link", { name: /Divisão sintética/u }),
  ).toHaveAttribute(
    "href",
    "/app/sharing/0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d",
  );
  expect(
    screen.getByRole("link", { name: /Empréstimo sintético/u }),
  ).toBeVisible();
  // Owed to me: half of the 40.00 split; I owe: the 15.50 debt.
  expect(screen.getAllByText(/20,00/u).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/15,50/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<SharingPageClient requestedPerson={null} skeleton={skeleton} />, {
    entityStore,
    locale: "pt-BR",
  });
  expect(
    screen.getByRole("heading", { level: 1, name: pt.Sharing.title }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("narrows the lists to the requested person", async () => {
  serveEntities(collections());
  renderUi(
    <SharingPageClient
      requestedPerson="Credor sintético"
      skeleton={skeleton}
    />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("link", {
        name: en.Sharing.clearFilter.replace("{name}", "Credor sintético"),
      }),
    ).toBeVisible(),
  );
  expect(
    screen.getByRole("link", { name: /Empréstimo sintético/u }),
  ).toBeVisible();
  expect(screen.queryByRole("link", { name: /Divisão sintética/u })).toBeNull();
});

it("hides amounts in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<SharingPageClient requestedPerson={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /Divisão sintética/u }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/20,00|40,00|15,50/u);
});

it("shows a neutral zero for an empty space (D-37)", async () => {
  serveEntities({});
  renderUi(<SharingPageClient requestedPerson={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByText(en.Sharing.owedEmpty)).toBeVisible(),
  );
  expect(screen.getAllByText(/R\$\s?0\.00/u).length).toBe(2);
  expect(document.body.textContent).not.toMatch(/unavailable|no data/iu);
});

it("shows an error instead of amounts and retries", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(<SharingPageClient requestedPerson={null} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Sharing.loadError),
  );
  expect(document.body.textContent).not.toMatch(/20\.00/u);
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: en.Sharing.retry }));
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /Divisão sintética/u }),
    ).toBeVisible(),
  );
});
