import { beforeEach, describe, expect, it, vi } from "vitest";
const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
import { GET } from "@/app/api/investments/assets/[id]/market/route";
import { POST } from "@/app/api/investments/market-quotes/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const origin = "http://vintilha.test",
  id = "11111111-1111-4111-8111-111111111111";
const context = () => ({ params: Promise.resolve({ id }) });
const request = (path: string, method = "GET", body?: string) =>
  new Request(`${origin}${path}`, {
    method,
    headers: {
      cookie: "synthetic=only",
      ...(method === "GET" ? {} : { origin }),
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body }),
  });
function fixture() {
  const investmentMarket = {
    asset: vi.fn(async () => ({
      assetId: id,
      eligible: false,
      reason: "no-ticker",
    })),
    recordQuotes: vi.fn(async () => ({
      items: [],
      counts: { recorded: 0, kept: 0, notFound: 0, unavailable: 0 },
    })),
  };
  compose.mockResolvedValue({
    access: { authorize: vi.fn(async () => ({})) },
    investmentMarket,
  });
  return investmentMarket;
}
beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  compose.mockReset();
});

describe("market data routes", () => {
  it("reads one asset's market context without caching the private answer", async () => {
    const market = fixture();
    const response = await GET(
      request(`/api/investments/assets/${id}/market`),
      context(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(market.asset).toHaveBeenCalledWith("synthetic=only", id);
  });
  it("passes the requested assets to the recording use case", async () => {
    const market = fixture();
    const body = JSON.stringify({ assetIds: [id] });
    const response = await POST(
      request("/api/investments/market-quotes", "POST", body),
    );
    expect(response.status).toBe(200);
    expect(market.recordQuotes).toHaveBeenCalledWith("synthetic=only", {
      assetIds: [id],
    });
  });
  it("answers 503 with a closed code when no provider is configured", async () => {
    const market = fixture();
    market.recordQuotes.mockRejectedValue(
      new ApplicationFailure("serviceUnavailable"),
    );
    const response = await POST(
      request("/api/investments/market-quotes", "POST", "{}"),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "serviceUnavailable" });
  });
  it("hides an unexpected provider error behind the generic answer", async () => {
    const market = fixture();
    market.asset.mockRejectedValue(new Error("brapi said: token abc"));
    const response = await GET(
      request(`/api/investments/assets/${id}/market`),
      context(),
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("token");
  });
});
