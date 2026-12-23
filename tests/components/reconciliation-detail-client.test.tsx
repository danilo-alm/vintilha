import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ReconciliationDetailClient } from "@/modules/reconciliation/components/reconciliation-detail-client";
import { startReconciliation } from "@/modules/reconciliation/commands/reconciliations";
import { emptyLedgerState } from "@/modules/transactions/domain/ledger";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import {
  syntheticAccount,
  syntheticEntries,
  syntheticReference,
} from "./entities";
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
const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const id = "0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d";
function collections(withReference: boolean) {
  const ledger = emptyLedgerState();
  startReconciliation(
    ledger,
    {
      requestId: id,
      accountId,
      from: "2026-11-01",
      to: "2026-11-10",
      statementBalance: "100.00",
      note: "",
    },
    { now: "2026-11-10T12:00:00.000Z" },
  );
  return {
    "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
    "balances.references": withReference
      ? [syntheticReference(accountId, "50.00", "2026-10-31")]
      : [],
    "ledger.labels": [
      {
        id: "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f",
        version: 1,
        name: "Categoria disponível sintética",
        type: "category",
        icon: "home",
        parentId: null,
        archived: false,
      },
    ],
    "ledger.entries": syntheticEntries({
      accountId,
      amount: "12.34",
      date: "2026-11-05",
      description: "Compra conciliada sintética",
    }),
    "ledger.reconciliations": JSON.parse(
      JSON.stringify(ledger.reconciliations),
    ) as unknown[],
  };
}

it("computes the reconciliation from the synced entities and reuses them on revisit", async () => {
  const fetch = serveEntities(collections(true));
  const entityStore = new EntityStore();
  const first = renderUi(
    <ReconciliationDetailClient id={id} skeleton={skeleton} />,
    { entityStore, locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeVisible(),
  );
  expect(screen.getByText("Compra conciliada sintética")).toBeInTheDocument();
  // 50.00 before the period, minus 12.34: 37.66 against a statement of 100.00.
  expect(screen.getAllByText(/37,66/u).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/62,34/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  first.unmount();
  renderUi(<ReconciliationDetailClient id={id} skeleton={skeleton} />, {
    entityStore,
    locale: "pt-BR",
  });
  expect(
    screen.getByRole("heading", { name: "Conta sintética" }),
  ).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("hides balances and differences in privacy mode", async () => {
  serveEntities(collections(true));
  renderUi(<ReconciliationDetailClient id={id} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Conta sintética" }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/37,66|62,34|12,34/u);
});

it("starts a new balance reference on today's date when there is none", async () => {
  serveEntities(collections(false));
  renderUi(<ReconciliationDetailClient id={id} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Informar saldo" }),
  );
  expect(await screen.findByLabelText("Data do saldo inicial")).toHaveValue(
    "10/11/2026",
  );
});

it("keeps available categories in the reconciliation movement form", async () => {
  serveEntities(collections(true));
  renderUi(<ReconciliationDetailClient id={id} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Adicionar lançamento" }),
  );
  fireEvent.click(await screen.findByRole("combobox", { name: "Categoria" }));
  expect(
    await screen.findByRole("option", {
      name: "Categoria disponível sintética",
    }),
  ).toBeVisible();
});

it("shows the error with retry for a reconciliation outside the space", async () => {
  serveEntities(collections(true));
  renderUi(
    <ReconciliationDetailClient
      id="0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b"
      skeleton={skeleton}
    />,
    { entityStore: new EntityStore(), locale: "en" },
  );
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.Reconciliation.loadError,
    ),
  );
  expect(screen.queryByText("Compra conciliada sintética")).toBeNull();
});
