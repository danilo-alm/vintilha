import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationFailure } from "@/modules/access/application/access";

const compose = vi.hoisted(() => vi.fn());
vi.mock("@/bootstrap/application", () => ({ application: compose }));
vi.mock("server-only", () => ({}));
import { noLimits } from "@/modules/limits/limits";
import { GET, POST } from "@/app/api/admin/email/route";

const origin = "http://localhost:3000";
const cookie = "better-auth.session_token=synthetic";
const panel = {
  checkedAt: "2026-11-05T12:00:00.000Z",
  paused: false,
  pausedSince: null,
  recent: [],
};
function app(administrator = vi.fn(async () => ({}))) {
  const administration = {
    emailPanel: vi.fn(async () => panel),
    emailCommand: vi.fn(async () => ({ changed: 1 })),
  };
  compose.mockResolvedValue({
    limits: noLimits,
    access: { administrator, identity: vi.fn() },
    administration,
  });
  return administration;
}
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${origin}/api/admin/email`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin,
      cookie,
      ...headers,
    },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  compose.mockReset();
});

describe("/api/admin/email", () => {
  it("returns the panel to the administrator, with no-store semantics of the wrapper", async () => {
    const administration = app();
    const response = await GET(
      new Request(`${origin}/api/admin/email`, { headers: { cookie } }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(panel);
    expect(administration.emailPanel).toHaveBeenCalledWith(cookie);
  });
  it("passes the command on with the caller's session", async () => {
    const administration = app();
    const response = await POST(post({ action: "pause" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ changed: 1 });
    expect(administration.emailCommand).toHaveBeenCalledWith(cookie, {
      action: "pause",
    });
  });
  it("refuses a participant before the use case", async () => {
    const administration = app(
      vi.fn(async () => {
        throw new ApplicationFailure("forbidden");
      }),
    );
    const response = await POST(post({ action: "retryFailed" }));
    expect(response.status).toBe(403);
    expect(administration.emailCommand).not.toHaveBeenCalled();
  });
  it("refuses a command from another origin", async () => {
    const administration = app();
    const response = await POST(
      post({ action: "resume" }, { origin: "https://outra.invalid" }),
    );
    expect(response.status).toBe(403);
    expect(administration.emailCommand).not.toHaveBeenCalled();
  });
});
