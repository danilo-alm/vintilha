import { screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EntityStore } from "@/lib/entity-store";
import { EmptySpaceProvider } from "@/lib/empty-space";
import { TransactionsPageSkeleton } from "@/modules/transactions/components/transactions-page-skeleton";
import { syntheticAccount } from "./entities";
import { renderUi, serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

// The screen of a space without accounts is one empty card: its loading must not promise a list.
const promisesList = () =>
  screen.getByRole("status").querySelector("[data-skeleton-list]") !== null;

it("draws the list while nothing is known", () => {
  renderUi(<TransactionsPageSkeleton />);
  expect(promisesList()).toBe(true);
});

it("draws only the empty card when the server said there are no accounts", () => {
  renderUi(
    <EmptySpaceProvider value>
      <TransactionsPageSkeleton />
    </EmptySpaceProvider>,
  );
  expect(promisesList()).toBe(false);
});

it("believes the entities of the tab over what the server said when the page opened", async () => {
  serveEntities({
    "accounts.accounts": [
      syntheticAccount("00000000-0000-4000-8000-000000000001", "Conta"),
    ],
  });
  const entityStore = new EntityStore();
  await entityStore.ensure(["accounts.accounts"]);
  renderUi(
    <EmptySpaceProvider value>
      <TransactionsPageSkeleton />
    </EmptySpaceProvider>,
    { entityStore },
  );
  await waitFor(() => expect(promisesList()).toBe(true));
});

it("draws the empty card for accounts without any movement", async () => {
  serveEntities({
    "accounts.accounts": [
      syntheticAccount("00000000-0000-4000-8000-000000000001", "Conta"),
    ],
  });
  const entityStore = new EntityStore();
  await entityStore.ensure(["accounts.accounts", "ledger.entries"]);
  renderUi(<TransactionsPageSkeleton />, { entityStore });
  await waitFor(() => expect(promisesList()).toBe(false));
});
