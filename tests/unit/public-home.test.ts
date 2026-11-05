import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationFailure } from "@/modules/access/application/access";

const { requestHeaders, compose, identity } = vi.hoisted(() => ({
  requestHeaders: vi.fn(),
  compose: vi.fn(),
  identity: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: requestHeaders }));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
import { publicHomeDestination } from "@/entrypoints/public-home";

describe("public home destination", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requestHeaders.mockResolvedValue(new Headers());
    compose.mockResolvedValue({ access: { identity } });
  });
  it("keeps the page public without initializing the private runtime for a visitor", async () => {
    expect(await publicHomeDestination()).toBe("/login");
    expect(compose).not.toHaveBeenCalled();
  });
  it("requires server authorization and returns only a destination for a valid owner", async () => {
    requestHeaders.mockResolvedValue(
      new Headers({ cookie: "synthetic-session" }),
    );
    identity.mockResolvedValue({
      userId: "private-user",
      role: "participant",
      blocked: false,
      mustChangePassword: false,
    });
    expect(await publicHomeDestination()).toBe("/app");
    expect(identity).toHaveBeenCalledExactlyOnceWith("synthetic-session");
  });
  it.each([
    { role: "administrator", mustChangePassword: false, expected: "/admin" },
    {
      role: "participant",
      mustChangePassword: true,
      expected: "/change-password",
    },
  ])(
    "uses the central access destination for $role with pending=$mustChangePassword",
    async ({ role, mustChangePassword, expected }) => {
      requestHeaders.mockResolvedValue(
        new Headers({ cookie: "synthetic-session" }),
      );
      identity.mockResolvedValue({
        userId: "private-user",
        role,
        blocked: false,
        mustChangePassword,
      });
      expect(await publicHomeDestination()).toBe(expected);
    },
  );
  it.each(["unauthenticated", "forbidden"] as const)(
    "offers login for %s without granting private access",
    async (code) => {
      requestHeaders.mockResolvedValue(
        new Headers({ cookie: "synthetic-session" }),
      );
      identity.mockRejectedValue(new ApplicationFailure(code));
      expect(await publicHomeDestination()).toBe("/login");
    },
  );
  it("keeps the public page available when the private runtime is unavailable", async () => {
    requestHeaders.mockResolvedValue(
      new Headers({ cookie: "vintilha-locale=en" }),
    );
    compose.mockRejectedValue(new Error("Private application unavailable"));
    expect(await publicHomeDestination()).toBe("/login");
    expect(identity).not.toHaveBeenCalled();
  });
});
