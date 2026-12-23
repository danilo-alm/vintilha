import { beforeEach, describe, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
import { noLimits } from "@/modules/limits/limits";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const base = "http://vintilha.test/api/auth";
const handler = vi.fn(),
  identity = vi.fn();
const post = (path: string, body = "{}", type = "application/json") =>
  new Request(`${base}/${path}`, {
    method: "POST",
    headers: { "content-type": type, cookie: "synthetic-session=abc" },
    body,
  });

beforeEach(() => {
  vi.resetAllMocks();
  handler.mockImplementation(async () => Response.json({ ok: true }));
  identity.mockResolvedValue({
    role: "participant",
    mustChangePassword: false,
  });
  compose.mockResolvedValue({
    auth: { handler },
    limits: noLimits,
    access: { identity },
  });
});

describe("Better Auth surface", () => {
  // Closed beta: accounts are provisioned, and these would bypass the controlled flows.
  it.each([
    "sign-up/email",
    "change-password",
    "update-user",
    "change-email",
    "delete-user",
    "forget-password",
    "reset-password",
    "list-sessions",
    "revoke-sessions",
    "admin/create-user",
    "sign-in/social",
  ])("does not expose %s", async (path) => {
    const response = await POST(post(path));
    expect(response.status).toBe(404);
    expect(handler).not.toHaveBeenCalled();
  });
  it.each([
    "sign-in/email",
    "sign-out",
    "two-factor/verify-totp",
    "two-factor/verify-backup-code",
  ])("reaches the SDK on %s without a prior identity", async (path) => {
    const response = await POST(post(path));
    expect(response.status).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
    expect(identity).not.toHaveBeenCalled();
  });
  it("reads the session with GET and forbids caching it", async () => {
    const response = await GET(new Request(`${base}/get-session`));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("re-serializes the body, so the SDK sees validated JSON only", async () => {
    await POST(post("sign-in/email", '{ "email" : "a@b.test" }'));
    const seen = handler.mock.calls[0]![0] as Request;
    expect(await seen.text()).toBe('{"email":"a@b.test"}');
  });
  it.each([
    ["malformed JSON", "{oops", "application/json"],
    ["another content type", "email=a", "application/x-www-form-urlencoded"],
  ])("refuses %s before the SDK", async (_, body, type) => {
    const response = await POST(post("sign-in/email", body, type));
    expect(response.status).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("second-factor management is member-only", () => {
  const paths = [
    "two-factor/enable",
    "two-factor/disable",
    "two-factor/generate-backup-codes",
    "two-factor/view-backup-codes",
    "two-factor/get-totp-uri",
  ];
  it.each(paths)("%s works for a participant", async (path) => {
    expect((await POST(post(path))).status).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
  });
  it.each(paths)("%s refuses an anonymous caller", async (path) => {
    identity.mockRejectedValue(new ApplicationFailure("unauthenticated"));
    expect((await POST(post(path))).status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
  it.each(paths)("%s refuses a pending password change", async (path) => {
    identity.mockResolvedValue({
      role: "participant",
      mustChangePassword: true,
    });
    expect((await POST(post(path))).status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
  it.each(paths)("%s refuses the platform administrator", async (path) => {
    identity.mockResolvedValue({
      role: "administrator",
      mustChangePassword: false,
    });
    expect((await POST(post(path))).status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
});

it("hides an unexpected failure", async () => {
  handler.mockRejectedValue(new Error("postgres://secret"));
  const response = await POST(post("sign-in/email"));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "unavailable" });
});
