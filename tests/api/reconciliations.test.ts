import { beforeAll, beforeEach, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));

import { noLimits } from "@/modules/limits/limits";
import { POST as start } from "@/app/api/reconciliations/route";

const origin = "http://vintilha.test";
const cookie = "synthetic-session=abc";
const tenantId = "33333333-3333-4333-8333-333333333333";
const reconciliation = {
  id: "44444444-4444-4444-8444-444444444444",
  version: 1,
  status: "open",
};
const input = {
  requestId: "55555555-5555-4555-8555-555555555555",
  accountId: "66666666-6666-4666-8666-666666666666",
  from: "2026-11-01",
  to: "2026-11-10",
  statementBalance: "100.00",
};

beforeAll(() => {
  vi.stubEnv("APP_URL", origin);
});
beforeEach(() => {
  compose.mockReset();
});

it("answers a started reconciliation with 201 Created", async () => {
  const reconciliations = { start: vi.fn(async () => reconciliation) };
  compose.mockResolvedValue({
    limits: noLimits,
    access: { authorize: vi.fn(async () => ({ tenantId })) },
    reconciliations,
  });
  const response = await start(
    new Request(`${origin}/api/reconciliations`, {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ reconciliation });
  expect(reconciliations.start).toHaveBeenCalledWith(cookie, input);
});
