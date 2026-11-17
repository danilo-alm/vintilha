import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ImportDetailClient } from "@/modules/imports/components/import-detail-client";
import { EntityStore } from "@/lib/entity-store";
import pt from "@/messages/pt-BR.json";
import { syntheticAccount } from "./entities";
import { Providers, renderUi, serveEntities } from "./render";

afterEach(() => vi.unstubAllGlobals());

const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
const batchId = "0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b";
const row = (line: number, status: string, description: string) => ({
  line,
  raw: ["2026-11-10", description, "-12.50"],
  date: "2026-11-10",
  amount: "-12.50",
  description,
  payee: "Loja sintética",
  fingerprint: "private-fingerprint",
  status,
  reason: null,
  recordId: status === "rejected" ? null : "synthetic-entry",
});
const collections = {
  "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
  "ledger.imports": [
    {
      id: batchId,
      version: 1,
      target: { type: "account", id: accountId },
      format: "csv",
      fileName: "lote-sintetico.csv",
      recordedAt: "2026-11-11T12:00:00.000Z",
      options: { mapping: { date: 0, description: 1, amount: 2 } },
      counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 0 },
      rows: [
        row(2, "imported", "Movimento importado sintético"),
        row(3, "duplicate", "Movimento repetido sintético"),
      ],
    },
  ],
};

it("shows each status's lines from the synced batch, computing filters locally", async () => {
  const fetch = serveEntities(collections);
  const entityStore = new EntityStore();
  const view = renderUi(
    <ImportDetailClient id={batchId} requestedStatus="duplicate" />,
    { entityStore, locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "lote-sintetico.csv" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText("Movimento repetido sintético")).toBeInTheDocument();
  expect(screen.queryByText("Movimento importado sintético")).toBeNull();
  expect(screen.getByRole("link", { name: /Duplicadas/u })).toHaveAttribute(
    "href",
    `/app/imports/${batchId}?status=duplicate`,
  );
  const reads = fetch.mock.calls.length;
  view.rerender(
    <Providers entityStore={entityStore} locale="pt-BR">
      <ImportDetailClient id={batchId} />
    </Providers>,
  );
  expect(screen.getByText("Movimento importado sintético")).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(reads);
});

it("says the batch does not exist when it is not among the synced entities", async () => {
  serveEntities(collections);
  renderUi(<ImportDetailClient id="0c0c0c0c-0c0c-4c0c-8c0c-0c0c0c0c0c0c" />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
  });
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      pt.Imports.batchNotFoundNote,
    ),
  );
});

it("hides line amounts in privacy mode", async () => {
  serveEntities(collections);
  renderUi(<ImportDetailClient id={batchId} />, {
    entityStore: new EntityStore(),
    locale: "pt-BR",
    hidden: true,
  });
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "lote-sintetico.csv" }),
    ).toBeInTheDocument(),
  );
  expect(document.body.textContent).not.toMatch(/12,50/u);
});

it("retries a transient failure in English", async () => {
  let fail = true;
  serveEntities(collections, () => fail);
  renderUi(<ImportDetailClient id={batchId} />, {
    entityStore: new EntityStore(),
    locale: "en",
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This import batch could not be loaded",
    ),
  );
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "lote-sintetico.csv" }),
    ).toBeInTheDocument(),
  );
});
