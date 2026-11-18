import { afterEach, expect, it, vi } from "vitest";
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { EntityStore } from "@/lib/entity-store";
import { EntityStoreProvider } from "@/lib/private-query-client";
import { useSyncedState } from "@/lib/synced-state";
import { serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

function Screen() {
  const { state } = useSyncedState(["accounts.accounts"]);
  return state ? <h1>Contas</h1> : <div role="status">Carregando</div>;
}
const tree = (store: EntityStore) => (
  <EntityStoreProvider value={store}>
    <Screen />
  </EntityStoreProvider>
);

it("hydrates the server skeleton even when the tab already loaded the collections", async () => {
  // The server never has the tab's entities: it renders the skeleton.
  const html = renderToString(tree(new EntityStore()));
  expect(html).toContain("Carregando");
  // The preload of the other collections may finish before this screen hydrates.
  serveEntities({ "accounts.accounts": [] });
  const loaded = new EntityStore();
  await loaded.ensure(["accounts.accounts"]);
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);
  const recoverable = vi.fn();
  await act(async () => {
    hydrateRoot(container, tree(loaded), { onRecoverableError: recoverable });
  });
  expect(recoverable).not.toHaveBeenCalled();
  expect(container.querySelector("h1")?.textContent).toBe("Contas");
  container.remove();
});
