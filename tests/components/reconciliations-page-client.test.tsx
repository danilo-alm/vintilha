import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ReconciliationsPageClient } from "@/modules/reconciliation/components/reconciliations-page-client";
import { startReconciliation } from "@/modules/reconciliation/commands/reconciliations";
import { emptyLedgerState } from "@/modules/transactions/domain/ledger";
import { EntityStore } from "@/lib/entity-store";
import en from "@/messages/en.json";
import {
  syntheticAccount,
  syntheticEntries,
  syntheticReference,
} from "./entities";
import { Providers, renderUi, serveEntities } from "./render";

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
const otherId = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
function collections() {
  const ledger = emptyLedgerState();
  const start = (id: string, account: string, to: string) =>
    startReconciliation(
      ledger,
      {
        requestId: id,
        accountId: account,
        from: "2026-11-01",
        to,
        statementBalance: "100.00",
        note: "",
      },
      { now: "2026-11-10T12:00:00.000Z" },
    );
  start("0d0d0d0d-0d0d-4d0d-8d0d-0d0d0d0d0d0d", accountId, "2026-11-10");
  start("0e0e0e0e-0e0e-4e0e-8e0e-0e0e0e0e0e0e", otherId, "2026-11-09");
  return {
    "accounts.accounts": [
      syntheticAccount(accountId, "Conta sintética"),
      syntheticAccount(otherId, "Outra conta sintética"),
    ],
    "balances.references": [
      syntheticReference(accountId, "50.00", "2026-10-31"),
    ],
    "ledger.entries": syntheticEntries({
      accountId,
      amount: "12.34",
      date: "2026-11-05",
    }),
    "ledger.reconciliations": JSON.parse(
      JSON.stringify(ledger.reconciliations),
    ) as unknown[],
  };
}

it("lists reconciliations with their difference and filters them locally", async () => {
  const fetch = serveEntities(collections());
  const entityStore = new EntityStore();
  const view = renderUi(
    <ReconciliationsPageClient input={{}} skeleton={skeleton} />,
    { entityStore, locale: "pt-BR" },
  );
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /^Conta sintética/u }),
    ).toBeVisible(),
  );
  expect(
    screen.getByRole("link", { name: /^Outra conta sintética/u }),
  ).toBeVisible();
  // 100.00 at the bank against 50.00 - 12.34 calculated.
  expect(screen.getAllByText(/62,34/u).length).toBeGreaterThan(0);
  const reads = fetch.mock.calls.length;
  view.rerender(
    <Providers entityStore={entityStore} locale="pt-BR">
      <ReconciliationsPageClient
        input={{ accountId: otherId }}
        skeleton={skeleton}
      />
    </Providers>,
  );
  expect(screen.queryByRole("link", { name: /^Conta sintética/u })).toBeNull();
  // The card and the way back to that account.
  expect(
    screen.getAllByRole("link", { name: /^Outra conta sintética/u }),
  ).toHaveLength(2);
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("hides differences and balances in privacy mode", async () => {
  serveEntities(collections());
  renderUi(<ReconciliationsPageClient input={{}} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /^Conta sintética/u }),
    ).toBeVisible(),
  );
  expect(document.body.textContent).not.toMatch(/62,34|100,00/u);
});

it("retries a failed read without showing old values", async () => {
  let fail = true;
  serveEntities(collections(), () => fail);
  renderUi(<ReconciliationsPageClient input={{}} skeleton={skeleton} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      en.Reconciliation.loadError,
    ),
  );
  fail = false;
  fireEvent.click(
    screen.getByRole("button", { name: en.Reconciliation.retry }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("link", { name: /^Conta sintética/u }),
    ).toBeVisible(),
  );
});
