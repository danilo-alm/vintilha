import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ImportDetailClient } from "@/modules/imports/components/import-detail-client";
import type { ImportDetailQueryResult } from "@/modules/imports/components/import-detail-query";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));
const makeClient = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
};

const page = {
  batch: {
    id: "synthetic-batch",
    target: { type: "account", id: "synthetic-account" },
    format: "csv",
    fileName: "lote-sintetico.csv",
    recordedAt: "2026-11-11T12:00:00.000Z",
    counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 0 },
    lines: [
      {
        line: 2,
        date: "2026-11-10",
        amount: "-12.50",
        description: "Movimento sintético",
        payee: "Loja sintética",
        recordId: "synthetic-entry",
        status: "duplicate",
      },
    ],
    lineCount: 1,
    rejected: [],
    status: "duplicate",
    fixed: 0,
    cycle: null,
  },
  target: {
    id: "synthetic-account",
    nickname: "Conta sintética",
    currency: "BRL",
    institutionId: null,
  },
  lineLimit: 500,
} as unknown as ImportDetailQueryResult;

it("shows the requested import lines and reuses the filter in navigation", async () => {
  const fetch = vi.fn(async () => jsonResponse(page));
  vi.stubGlobal("fetch", fetch);
  renderUi(
    <ImportDetailClient id="synthetic-batch" requestedStatus="duplicate" />,
    { queryClient: makeClient(), locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "lote-sintetico.csv" }),
    ).toBeInTheDocument(),
  );
  expect(screen.getByText("Movimento sintético")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Duplicadas/u })).toHaveAttribute(
    "href",
    "/app/imports/synthetic-batch?status=duplicate",
  );
  expect(fetch).toHaveBeenCalledWith(
    "/api/imports/synthetic-batch/page?status=duplicate",
    { credentials: "same-origin", cache: "no-store" },
  );
});

it("retries a transient private detail failure in English", async () => {
  let fail = true;
  const fetch = vi.fn(async () =>
    fail ? jsonResponse({ error: "unavailable" }, 503) : jsonResponse(page),
  );
  vi.stubGlobal("fetch", fetch);
  renderUi(<ImportDetailClient id="synthetic-batch" />, {
    queryClient: makeClient(),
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
  expect(fetch).toHaveBeenCalledTimes(2);
});
