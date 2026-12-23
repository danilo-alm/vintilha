import { beforeEach, describe, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));

import { MemoryLimitStore } from "@/adapters/limits/stores";
import { POST } from "@/app/api/auth/[...all]/route";
import { CountedLimits, limitRules } from "@/modules/limits/limits";

const handler = vi.fn();
const attempt = (email: string, path = "sign-in/email", cookie = "") =>
  POST(
    new Request(`http://vintilha.test/api/auth/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ email, password: "synthetic", code: "000000" }),
    }),
  );
const answer = (status: number, body: object = {}) =>
  handler.mockImplementation(async () => Response.json(body, { status }));
const repeat = async (times: number, act: () => Promise<Response>) => {
  for (let i = 0; i < times; i += 1) await act();
};

beforeEach(() => {
  handler.mockReset();
  compose.mockResolvedValue({
    auth: { handler },
    limits: new CountedLimits(new MemoryLimitStore(), (s) => s),
  });
});

describe("sign-in attempts", () => {
  const { max } = limitRules.attempt;
  it("stops guessing one account before checking the password, and only that account", async () => {
    answer(401);
    await repeat(max, () => attempt("a@synthetic.invalid"));
    const refused = await attempt(" A@synthetic.invalid ");
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(handler).toHaveBeenCalledTimes(max);
    expect((await attempt("b@synthetic.invalid")).status).toBe(401);
  });
  it("forgets earlier mistakes after a sign-in", async () => {
    answer(401);
    await repeat(max - 1, () => attempt("a@synthetic.invalid"));
    answer(200, { user: {} });
    await attempt("a@synthetic.invalid");
    answer(401);
    expect((await attempt("a@synthetic.invalid")).status).toBe(401);
  });
  it("keeps counting while the second factor is missing", async () => {
    answer(200, { twoFactorRedirect: true });
    await repeat(max, () => attempt("a@synthetic.invalid"));
    expect((await attempt("a@synthetic.invalid")).status).toBe(429);
  });
  it("limits the codes tried for one pending sign-in", async () => {
    answer(401);
    const code = () => attempt("", "two-factor/verify-totp", "pending=1");
    await repeat(max, code);
    expect((await code()).status).toBe(429);
  });
});
