import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { SharingDetailClient } from "@/modules/sharing/components/sharing-detail-client";
import { createSplit } from "@/modules/sharing/commands/sharing";
import { me, storeSharing } from "@/modules/sharing/domain/sharing";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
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
const id = "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d";
function collections() {
  const state = { expenses: [], obligations: [] };
  const expense = createSplit(state, {
    requestId: id,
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
  return {
    "accounts.accounts": [
      syntheticAccount(
        "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
        "Conta sintética",
      ),
    ],
    // Stored as the server syncs it: settlement amounts kept apart.
    "sharing.expenses": [storeSharing(expense)],
  };
}

it("computes the split from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const first = renderUi(<SharingDetailClient id={id} skeleton={skeleton} />, {
    entityStore,
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Divisão sintética" }),
    ).toBeVisible(),
  );
  expect(screen.getAllByText(/20,00/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<SharingDetailClient id={id} skeleton={skeleton} />, {
    entityStore,
    locale: "pt-BR",
  });
  expect(
    screen.getByRole("heading", { name: "Divisão sintética" }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("hides amounts in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<SharingDetailClient id={id} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Divisão sintética" }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/20,00|40,00/u);
});

it("shows the error with retry for a split outside the space", async () => {
  serveEntities(collections());
  renderUi(
    <SharingDetailClient
      id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b"
      skeleton={skeleton}
    />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(en.Sharing.loadError),
  );
  expect(screen.getByRole("button", { name: en.Sharing.retry })).toBeVisible();
});
