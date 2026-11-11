import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { PlanningHomeClient } from "@/modules/planning/components/planning-home-client";
import { privateQueryKeys } from "@/lib/private-query";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function makeClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(client);
  return client;
}

const summary = {
  projection: { projected: "150.00", until: "2026-11-30" },
  goals: { totalReserved: "12.50", count: 1 },
  budgets: {
    count: 1,
    alerts: 1,
    items: [
      {
        id: "synthetic-budget",
        name: "Limite sintético",
        available: "-20.00",
        state: "over",
      },
    ],
  },
  agenda: [
    {
      type: "occurrence",
      refId: "synthetic-recurrence",
      date: "2026-11-14",
      effectiveDate: "2026-11-16",
      title: "Despesa sintética",
      amount: "1000.00",
      kind: "expense",
    },
  ],
};

it("shows the initial skeleton and reuses the planning summary on revisit", async () => {
  const fetcher = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("/api/planning/summary");
      expect(init).toMatchObject({
        credentials: "same-origin",
        cache: "no-store",
      });
      return jsonResponse(summary);
    },
  );
  vi.stubGlobal("fetch", fetcher);
  const client = makeClient();
  const first = renderUi(<PlanningHomeClient />, {
    queryClient: client,
    locale: "pt-BR",
  });
  expect(screen.getByRole("status")).toHaveAttribute("data-page-skeleton");
  await waitFor(() =>
    expect(screen.getByText("Despesa sintética")).toBeInTheDocument(),
  );
  expect(
    screen.getByRole("heading", { name: "Planejamento" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Limite sintético")).toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(1);
  first.unmount();

  renderUi(<PlanningHomeClient />, { queryClient: client, locale: "pt-BR" });
  expect(screen.getByText("Despesa sintética")).toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("hides stale values after a failed refresh and retries in English", async () => {
  let fail = false;
  let reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      reads += 1;
      return fail
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse(summary);
    }),
  );
  const client = makeClient();
  renderUi(<PlanningHomeClient />, { queryClient: client, locale: "en" });
  await waitFor(() =>
    expect(screen.getByText("Despesa sintética")).toBeInTheDocument(),
  );

  fail = true;
  await client.invalidateQueries({
    queryKey: privateQueryKeys.planningSummary,
  });
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Planning could not be loaded",
    ),
  );
  expect(screen.queryByText("Despesa sintética")).not.toBeInTheDocument();
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.getByText("Despesa sintética")).toBeInTheDocument(),
  );
  expect(reads).toBe(3);
});
