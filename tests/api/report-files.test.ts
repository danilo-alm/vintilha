import { beforeEach, describe, expect, it, vi } from "vitest";
const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "pt-BR" }));
import { noLimits } from "@/modules/limits/limits";
import { GET, POST } from "@/app/api/reports/versions/[id]/pdf/route";
import { GET as status } from "@/app/api/reports/versions/[id]/pdf/status/route";
import { ApplicationFailure } from "@/modules/access/application/access";
const origin = "http://vintilha.test",
  id = "11111111-1111-4111-8111-111111111111";
const context = () => ({ params: Promise.resolve({ id }) });
const request = (path = "", method = "GET", body?: string) =>
  new Request(`${origin}/api/reports/versions/${id}/pdf${path}`, {
    method,
    headers: {
      cookie: "synthetic=only",
      origin,
      "content-type": "application/json",
    },
    ...(body === undefined ? {} : { body }),
  });
function fixture() {
  const files = {
    request: vi.fn(async () => ({ id, status: "pending" })),
    status: vi.fn(async () => ({ id, status: "processing" })),
    download: vi.fn(async () => ({
      bytes: new Uint8Array([37, 80, 68, 70]),
      name: "synthetic.pdf",
    })),
  };
  compose.mockResolvedValue({
    limits: noLimits,
    access: { authorize: vi.fn(async () => ({})) },
    reportFiles: files,
  });
  return files;
}
beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  compose.mockReset();
});
describe("asynchronous report PDF routes", () => {
  it("returns 202 while work is queued and passes the explicit locale", async () => {
    const files = fixture();
    const response = await POST(
      request("", "POST", JSON.stringify({ locale: "en" })),
      context(),
    );
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ id, status: "pending" });
    expect(files.request).toHaveBeenCalledWith("synthetic=only", id, {
      locale: "en",
    });
  });
  it("returns 200 for an existing ready artifact", async () => {
    const files = fixture();
    files.request.mockResolvedValue({ id, status: "ready" });
    expect(
      (
        await POST(
          request("", "POST", JSON.stringify({ locale: "pt-BR" })),
          context(),
        )
      ).status,
    ).toBe(200);
  });
  it("validates JSON before requesting a file", async () => {
    const files = fixture();
    expect((await POST(request("", "POST", "{"), context())).status).toBe(400);
    expect(files.request).not.toHaveBeenCalled();
  });
  it("reads status without cache or creating a request", async () => {
    const files = fixture();
    const response = await status(request("/status?locale=en"), context());
    expect(await response.json()).toEqual({ id, status: "processing" });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(files.status).toHaveBeenCalledWith("synthetic=only", id, "en");
    expect(files.request).not.toHaveBeenCalled();
  });
  it("downloads authorized bytes with private headers and request locale fallback", async () => {
    const files = fixture();
    const response = await GET(request(), context());
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([37, 80, 68, 70]),
    );
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain(
      "synthetic.pdf",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(files.download).toHaveBeenCalledWith("synthetic=only", id, "pt-BR");
  });
  it("refuses unfinished downloads and sanitizes unexpected errors", async () => {
    const files = fixture();
    files.download.mockRejectedValue(new ApplicationFailure("conflict"));
    expect((await GET(request("?locale=en"), context())).status).toBe(409);
    files.download.mockRejectedValue(new Error("private contents"));
    const response = await GET(request("?locale=en"), context());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});
