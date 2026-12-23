import { noLimits } from "@/modules/limits/limits";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { compose, identity } = vi.hoisted(() => ({
  compose: vi.fn(),
  identity: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));

import { GET } from "@/app/access/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie: string | undefined = "synthetic-session=abc") =>
  new Request("http://vintilha.test/access?next=https://untrusted.invalid", {
    headers: cookie ? { cookie } : {},
  });

beforeEach(() => {
  vi.resetAllMocks();
  compose.mockResolvedValue({ limits: noLimits, access: { identity } });
});

describe("the post-login handoff", () => {
  it.each([
    ["participant", false, "/app"],
    ["administrator", false, "/admin"],
    ["participant", true, "/change-password"],
    ["administrator", true, "/change-password"],
  ])(
    "sends %s (password change: %s) directly to %s",
    async (role, mustChangePassword, destination) => {
      identity.mockResolvedValue({ role, mustChangePassword });
      const response = await GET(request());
      expect(identity).toHaveBeenCalledExactlyOnceWith("synthetic-session=abc");
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(destination);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.has("content-type")).toBe(false);
      expect(await response.text()).toBe("");
    },
  );

  it.each(["unauthenticated", "forbidden"] as const)(
    "returns a %s caller to login without rendering a page",
    async (code) => {
      identity.mockRejectedValue(new ApplicationFailure(code));
      const response = await GET(request());
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("/login");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(await response.text()).toBe("");
    },
  );

  it("passes the absence of a cookie through authorization", async () => {
    identity.mockRejectedValue(new ApplicationFailure("unauthenticated"));
    const response = await GET(request(""));
    expect(identity).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(response.headers.get("location")).toBe("/login");
  });

  it("returns a sanitized operational failure instead of asking for credentials again", async () => {
    compose.mockRejectedValue(new Error("postgres://synthetic-secret"));
    const response = await GET(request());
    expect(response.status).toBe(503);
    expect(response.headers.has("location")).toBe(false);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});
