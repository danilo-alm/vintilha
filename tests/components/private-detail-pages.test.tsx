import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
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

it.each([
  [
    "sharing",
    SharingDetailClient,
    sharing,
    "/api/sharing/sharing-synthetic/page",
    "Divisão sintética",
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
    const id = "sharing-synthetic";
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
