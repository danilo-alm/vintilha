import { afterEach, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { ReportDetailClient } from "@/modules/reports/components/report-detail-client";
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
