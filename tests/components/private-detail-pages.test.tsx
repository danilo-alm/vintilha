import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { AssetDetailClient } from "@/modules/investments/components/asset-detail-client";
import { ReconciliationDetailClient } from "@/modules/reconciliation/components/reconciliation-detail-client";
import { ReportDetailClient } from "@/modules/reports/components/report-detail-client";
import { SharingDetailClient } from "@/modules/sharing/components/sharing-detail-client";
import { jsonResponse, renderUi } from "./render";

const clients: QueryClient[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.clear());
  vi.unstubAllGlobals();
});
const client = () => {
  const value = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  clients.push(value);
  return value;
};
const skeleton = (
  <div data-page-skeleton role="status">
    Loading
  </div>
);

const report = {
  version: {
    id: "report-synthetic",
    version: 1,
    type: "summary" as const,
    from: "2026-11-01",
    to: "2026-11-10",
    number: 1,
    generatedAt: "2026-11-10T12:00:00.000Z",
    origin: "manual" as const,
    document: {
      type: "summary" as const,
      from: "2026-11-01",
      to: "2026-11-10",
      currency: "BRL" as const,
      basis: "cash",
      accountNames: [],
      generatedAt: "2026-11-10T12:00:00.000Z",
      sections: [],
      limitations: [],
    },
  },
};
const sharing = {
  expense: {
    id: "sharing-synthetic",
    description: "Divisão sintética",
    date: "2026-11-10",
    paidBy: "owner",
    method: "equal" as const,
    total: "40.00",
    disbursed: "40.00",
    myShare: "20.00",
    people: ["owner", "Pessoa sintética"],
    shares: { owner: "20.00", "Pessoa sintética": "20.00" },
    open: [{ person: "Pessoa sintética", amount: "20.00" }],
    settlements: [],
    entryId: null,
  },
  accounts: [{ id: "account-synthetic", nickname: "Conta sintética" }],
  today: "2026-11-10",
};
const reconciliation = {
  item: {
    id: "reconciliation-synthetic",
    version: 1,
    accountId: "account-synthetic",
    from: "2026-11-01",
    to: "2026-11-10",
    statementBalance: "100.00",
    calculated: "100.00",
    difference: "0.00",
    status: "closed" as const,
    note: "",
    limitation: null,
    referenceDate: null,
    pendingCount: 0,
    canClose: false,
    adjustmentEntryId: null,
    entryCount: 2,
    movementCount: 1,
  },
  account: {
    id: "account-synthetic",
    nickname: "Conta sintética",
    currency: "BRL" as const,
    institutionId: "bb",
  },
  accounts: [
    {
      id: "account-synthetic",
      nickname: "Conta sintética",
      currency: "BRL" as const,
      institutionId: "bb",
      archived: false,
    },
  ],
  labels: [],
  result: {
    filters: {},
    entries: [],
    evidence: [],
    pending: [],
    unconverted: [],
    entryCount: 4,
  },
  today: "2026-11-10",
};
const asset = {
  view: {
    asset: {
      id: "asset-synthetic",
      name: "Ativo sintético",
      ticker: "SINT3",
      assetClass: "stock" as const,
      listed: true,
      currency: "BRL" as const,
      version: 1,
      archived: false,
    },
    declarations: [],
    quotes: [],
    incomes: [],
  },
  operations: [],
  events: [],
  brokers: [],
  accountNames: {},
  holding: undefined,
  realized: null,
  market: { configured: false, source: "synthetic" },
  ineligible: "not-configured",
  creditSuggestions: {},
  today: "2026-11-10",
};

it("caches a report detail in memory and retries a failed read", async () => {
  let fail = true;
  let detailReads = 0;
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input).endsWith("/page")) {
      detailReads += 1;
      expect(String(input)).toBe("/api/reports/versions/report-synthetic/page");
      return fail
        ? jsonResponse({ error: "unavailable" }, 503)
        : jsonResponse(report);
    }
    return jsonResponse({ status: "missing" });
  });
  vi.stubGlobal("fetch", fetcher);
  const queryClient = client();
  const props = {
    id: "report-synthetic",
    skeleton,
  };
  const first = renderUi(<ReportDetailClient {...props} />, {
    queryClient,
    locale: "en",
  });
  await waitFor(() => expect(screen.getByRole("alert")).toBeVisible());
  fail = false;
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { level: 1, name: "Period summary" }),
    ).toBeVisible(),
  );
  first.unmount();
  renderUi(<ReportDetailClient {...props} />, { queryClient, locale: "en" });
  expect(
    screen.getByRole("heading", { level: 1, name: "Period summary" }),
  ).toBeVisible();
  expect(detailReads).toBe(2);
});

it("uses the server date for a new balance reference on a reconciliation", async () => {
  const noReference = {
    ...reconciliation,
    item: {
      ...reconciliation.item,
      status: "open" as const,
      calculated: null,
      difference: null,
      limitation: "noReference",
    },
    today: "2026-11-10",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => jsonResponse(noReference)),
  );
  renderUi(
    <ReconciliationDetailClient
      id="reconciliation-synthetic"
      skeleton={skeleton}
    />,
    { queryClient: client(), locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Informar saldo" }),
    ).toBeVisible(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Informar saldo" }));
  expect(await screen.findByLabelText("Data da referência")).toHaveValue(
    "10/11/2026",
  );
});

it("keeps available categories in the reconciliation movement form", async () => {
  const withDifference = {
    ...reconciliation,
    item: {
      ...reconciliation.item,
      status: "open" as const,
      calculated: "0.00",
      difference: "100.00",
      limitation: null,
    },
    labels: [
      {
        id: "available-category-synthetic",
        name: "Categoria disponível sintética",
        type: "category" as const,
        icon: "home" as const,
        parentId: null,
        version: 1,
      },
    ],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => jsonResponse(withDifference)),
  );
  renderUi(
    <ReconciliationDetailClient
      id="reconciliation-synthetic"
      skeleton={skeleton}
    />,
    { queryClient: client(), locale: "pt-BR" },
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: "Adicionar movimentação",
      }),
    ).toBeVisible(),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Adicionar movimentação" }),
  );
  fireEvent.click(await screen.findByRole("combobox", { name: "Categoria" }));
  expect(
    await screen.findByRole("option", {
      name: "Categoria disponível sintética",
    }),
  ).toBeVisible();
});

it.each([
  [
    "sharing",
    SharingDetailClient,
    sharing,
    "/api/sharing/sharing-synthetic/page",
    "Divisão sintética",
  ],
  [
    "reconciliation",
    ReconciliationDetailClient,
    reconciliation,
    "/api/reconciliations/reconciliation-synthetic/page",
    "Conta sintética",
  ],
  [
    "asset",
    AssetDetailClient,
    asset,
    "/api/investments/assets/asset-synthetic/page",
    "Ativo sintético",
  ],
] as const)(
  "loads and revisits %s detail from its memory query",
  async (_, Page, data, url, heading) => {
    const fetcher = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toBe(url);
        expect(init).toMatchObject({
          cache: "no-store",
          credentials: "same-origin",
        });
        return jsonResponse(data);
      },
    );
    vi.stubGlobal("fetch", fetcher);
    const queryClient = client();
    const id = url.includes("sharing")
      ? "sharing-synthetic"
      : url.includes("reconciliations")
        ? "reconciliation-synthetic"
        : "asset-synthetic";
    const first = renderUi(<Page id={id} skeleton={skeleton} />, {
      queryClient,
      locale: "pt-BR",
    });
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: heading })).toBeVisible(),
    );
    first.unmount();
    renderUi(<Page id={id} skeleton={skeleton} />, {
      queryClient,
      locale: "pt-BR",
    });
    expect(screen.getByRole("heading", { name: heading })).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(1);
  },
);
