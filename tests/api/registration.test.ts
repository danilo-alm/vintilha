import { beforeEach, describe, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));

import { MemoryLimitStore } from "@/adapters/limits/stores";
import { POST } from "@/app/api/access/registration/route";
import { ApplicationFailure } from "@/modules/access/application/access";
import { CountedLimits, limitRules } from "@/modules/limits/limits";

const origin = "http://vintilha.test";
const create = vi.fn();
const person = {
  name: "Pessoa Sintética",
  email: "pessoa@synthetic.invalid",
  password: "uma frase sintética",
};
const post = (headers: Record<string, string> = { origin }, body = person) =>
  POST(
    new Request(`${origin}/api/access/registration`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.stubEnv("APP_URL", origin);
  create.mockReset();
  compose.mockResolvedValue({
    registration: { create },
    limits: new CountedLimits(new MemoryLimitStore(), (s) => s),
  });
});

describe("POST /api/access/registration", () => {
  it("creates without a session and answers nothing about the person", async () => {
    const response = await post();
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ created: true });
    expect(create).toHaveBeenCalledWith(person);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it.each([{}, { origin: "https://outro.invalid" }])(
    "refuses another origin (%o)",
    async (headers) => {
      expect((await post(headers as Record<string, string>)).status).toBe(403);
      expect(create).not.toHaveBeenCalled();
    },
  );
  it("maps a used e-mail, a refused input and a closed sign-up", async () => {
    for (const [code, status] of [
      ["conflict", 409],
      ["invalid", 400],
      ["notFound", 404],
    ] as const) {
      create.mockRejectedValueOnce(new ApplicationFailure(code));
      expect((await post()).status).toBe(status);
    }
  });
  it("stops a script before the password is hashed", async () => {
    const { max } = limitRules.registrationEveryone;
    for (let i = 0; i < max; i += 1) await post();
    const refused = await post();
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(create).toHaveBeenCalledTimes(max);
  });
});
