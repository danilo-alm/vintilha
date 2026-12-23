import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { compose } = vi.hoisted(() => ({ compose: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "pt-BR",
  getTranslations: async () => (key: string) => key,
}));

import { ApplicationFailure } from "@/modules/access/application/access";
import { RateLimitFailure } from "@/modules/limits/limits";
import { tokenScopes } from "@/modules/api-tokens/application/tokens";
import { tokenSession } from "@/adapters/identity/api-tokens";
import { openApiDocument } from "@/modules/api-tokens/openapi";
import {
  allHandlers,
  contextFor,
  deny,
  fakeApplication,
  mutations,
  origin,
  requestFor,
  sessionCookie,
  syntheticId,
  type RouteHandler,
  type ServiceCall,
} from "./route-harness";

const all = await allHandlers();
const isPublicContract = ({ path }: RouteHandler) => path === "/api/v1/openapi";
const isAuth = ({ path }: RouteHandler) => path.startsWith("/api/auth/");
const isMcp = ({ path }: RouteHandler) => path === "/api/mcp";
const isToken = ({ path }: RouteHandler) => path.startsWith("/api/v1/");
const isAdmin = ({ path }: RouteHandler) => path.startsWith("/api/admin/");
/** Open sign-up has no session by nature; `registration.test.ts` covers its origin, limits and input. */
const isRegistration = ({ path }: RouteHandler) =>
  path === "/api/access/registration";
/** Cookie-authenticated: the handlers a browser session reaches. */
const cookieRoutes = all.filter(
  (route) =>
    !isAuth(route) &&
    !isMcp(route) &&
    !isToken(route) &&
    !isRegistration(route),
);
const tokenRoutes = all.filter(
  (route) => isToken(route) && !isPublicContract(route),
);
const label = ({ method, path }: RouteHandler) => `${method} ${path}`;
/** Act on the address alone. A new entry here is a decision: any other mutation must validate a JSON body. */
const bodyless = new Set([
  "DELETE /api/attachments/[id]",
  "DELETE /api/cards/[id]/installments/[groupId]",
  "DELETE /api/cards/[id]/obligations/[obligationId]",
  "DELETE /api/investments/events/[id]",
  "DELETE /api/investments/operations/[id]",
  "DELETE /api/ledger/rates/[id]",
  "DELETE /api/ledger/rules/[id]",
  "DELETE /api/ledger/transfers/[id]",
  "DELETE /api/ledger/views/[id]",
  "DELETE /api/reconciliations/[id]",
  "DELETE /api/reports/closings/[id]",
  "DELETE /api/sharing/[id]",
  "DELETE /api/tokens/[id]",
  "POST /api/external/connections",
  "POST /api/external/suggest-category",
  "POST /api/ledger/batch/[id]/undo",
  "POST /api/ledger/rules/[id]/apply",
]);
const cases = (routes: RouteHandler[]) =>
  routes.map((route) => [label(route), route] as const);
const run = (route: RouteHandler, options?: Parameters<typeof requestFor>[1]) =>
  route.handler(requestFor(route, options), contextFor(route.path));

/** Valid enough to pass the few schemas that live in the handler, so its use case is really reached. */
const validBodies: Record<string, string> = {
  "PATCH /api/access/profile": JSON.stringify({ name: "Pessoa Sintética" }),
  "PATCH /api/accounts/[id]": JSON.stringify({
    action: "archive",
    version: 1,
    archived: true,
  }),
  "POST /api/planning/scenarios/run": JSON.stringify({ id: syntheticId }),
  "PATCH /api/ledger/labels/[id]": JSON.stringify({
    version: 1,
    details: { name: "Mercado", type: "category", parentId: null },
  }),
};
const participant = {
  userId: syntheticId,
  role: "participant",
  blocked: false,
  mustChangePassword: false,
};
function signedIn(behaviour?: (call: ServiceCall) => unknown) {
  const access = {
    authorize: vi.fn(async () => ({ tenantId: syntheticId })),
    identity: vi.fn(async () => participant),
    administrator: vi.fn(async () => ({ userId: syntheticId })),
    tokenScopes: vi.fn(async () => [...tokenScopes]),
  };
  const fake = fakeApplication(access, behaviour);
  compose.mockResolvedValue(fake.app);
  return { ...fake, access };
}
function anonymous(code: ApplicationFailure["code"] = "unauthenticated") {
  const access = {
    authorize: deny(code),
    identity: deny(code),
    administrator: deny(code),
    tokenScopes: deny(code),
  };
  const fake = fakeApplication(access);
  compose.mockResolvedValue(fake.app);
  return { ...fake, access };
}
const credentials = {
  cookie: sessionCookie,
  authorization: "Bearer vtl_synthetic",
};

beforeAll(() => {
  vi.stubEnv("APP_URL", origin);
});
beforeEach(() => {
  compose.mockReset();
});

describe("API inventory", () => {
  it("discovers every handler from disk", () => {
    expect(all.length).toBeGreaterThan(150);
    expect(cookieRoutes.length).toBeGreaterThan(130);
  });
  it("keeps the tokened API read-only (RF-30)", () => {
    expect(
      all.filter(isToken).filter(({ method }) => method !== "GET"),
    ).toEqual([]);
  });
  it("publishes an OpenAPI contract with exactly the routes that exist", () => {
    expect(Object.keys(openApiDocument.paths).sort()).toEqual(
      tokenRoutes.map(({ path }) => path).sort(),
    );
  });
});

describe("no private handler answers an anonymous caller", () => {
  it.each(cases([...cookieRoutes, ...tokenRoutes]))(
    "%s → 401 without touching a use case",
    async (_, route) => {
      const { calls } = anonymous();
      const response = await run(route, { headers: {} });
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthenticated" });
      expect(calls).toEqual([]);
    },
  );
});

describe("cookie-authenticated mutations accept only their own origin", () => {
  const routes = cookieRoutes.filter(({ method }) =>
    mutations.includes(method),
  );
  it.each(cases(routes))(
    "%s rejects a foreign origin before composing the application",
    async (_, route) => {
      signedIn();
      const response = await run(route, {
        headers: { cookie: sessionCookie, origin: "http://attacker.test" },
      });
      expect(response.status).toBe(403);
      expect(compose).not.toHaveBeenCalled();
    },
  );
  it.each(cases(routes))(
    "%s rejects a request without an Origin header",
    async (_, route) => {
      signedIn();
      const response = await run(route, {
        headers: { cookie: sessionCookie },
        sameOrigin: false,
      });
      expect(response.status).toBe(403);
      expect(compose).not.toHaveBeenCalled();
    },
  );
});

describe("the session reaches the use case that enforces the tenant", () => {
  it.each(cases(cookieRoutes.filter((route) => !noUseCase(route))))(
    "%s passes the caller's own cookie to every use case",
    async (name, route) => {
      const { calls } = signedIn();
      if (uploadRoute(route)) {
        const form = new FormData();
        form.set("file", new File(["%PDF"], "recibo.pdf"));
        await route.handler(
          new Request(requestFor(route, { body: null }).url, {
            method: "POST",
            headers: { cookie: sessionCookie, origin },
            body: form,
          }),
          contextFor(route.path),
        );
      } else
        await run(route, {
          headers: { cookie: sessionCookie },
          body: validBodies[name] ?? "{}",
        });
      const reached = calls.filter(({ service }) => service !== "auth");
      expect(reached.length).toBeGreaterThan(0);
      for (const call of reached) expect(call.args[0]).toBe(sessionCookie);
    },
  );
  it.each(cases(tokenRoutes))(
    "%s uses the token as the session, never a cookie",
    async (_, route) => {
      const { calls } = signedIn();
      await run(route, { headers: credentials });
      expect(calls.length).toBeGreaterThan(0);
      for (const call of calls)
        expect(call.args[0]).toBe(tokenSession("vtl_synthetic"));
    },
  );
});
function noUseCase(route: RouteHandler) {
  // These read identity directly: they have no tenant use case to scope.
  return [
    "GET /api/access/destination",
    "GET /api/access/profile",
    "PATCH /api/access/profile",
  ].includes(label(route));
}
function uploadRoute(route: RouteHandler) {
  return label(route) === "POST /api/ledger/entries/[id]/attachments";
}

describe("failures never reveal internals", () => {
  const secret = "postgresql://admin:hunter2@db.internal/vintilha";
  it.each(cases([...cookieRoutes, ...tokenRoutes]))(
    "%s turns an unexpected error into an opaque response",
    async (name, route) => {
      const { calls } = signedIn(() => {
        throw new Error(secret);
      });
      const response = await run(route, {
        headers: credentials,
        body: validBodies[name] ?? "{}",
      });
      const body = await response.text();
      expect(body).not.toContain("hunter2");
      expect(body).not.toContain("db.internal");
      if (calls.length) expect(response.status).toBeGreaterThanOrEqual(400);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    },
  );
  it.each([
    ["invalid", 400],
    ["unauthenticated", 401],
    ["forbidden", 403],
    ["passwordChangeRequired", 403],
    ["notFound", 404],
    ["conflict", 409],
    ["capacity", 429],
    ["serviceUnavailable", 503],
  ] as const)(
    "maps %s to %i through all three authentication wrappers",
    async (code, status) => {
      const sample = (path: string) =>
        all.find((route) => route.path === path && route.method === "GET")!;
      for (const route of [
        sample("/api/accounts"),
        sample("/api/admin/overview"),
        sample("/api/v1/accounts"),
      ]) {
        signedIn(() => {
          throw new ApplicationFailure(code);
        });
        const response = await run(route, { headers: credentials });
        expect(response.status).toBe(status);
        expect(await response.json()).toEqual({ error: code });
      }
    },
  );
});

describe("every signed-in request counts toward a limit", () => {
  it.each(cases([...cookieRoutes, ...tokenRoutes]))(
    "%s answers 429 with the wait, without reaching a use case",
    async (name, route) => {
      const { calls, limits } = signedIn();
      limits.take.mockRejectedValue(new RateLimitFailure(37));
      const response = await run(route, {
        headers: credentials,
        body: validBodies[name] ?? "{}",
      });
      expect(response.status).toBe(429);
      expect(response.headers.get("retry-after")).toBe("37");
      expect(await response.json()).toEqual({ error: "rateLimited" });
      expect(calls).toEqual([]);
    },
  );
});

describe("capabilities", () => {
  const privateRoutes = cookieRoutes.filter(
    (route) => !isAdmin(route) && !route.path.startsWith("/api/access/"),
  );
  it.each(cases(privateRoutes))(
    "%s asks for the capability its HTTP method implies",
    async (name, route) => {
      const { access } = signedIn();
      await run(route, {
        headers: { cookie: sessionCookie },
        body: validBodies[name] ?? "{}",
      });
      expect(access.authorize).toHaveBeenCalledWith(
        sessionCookie,
        mutations.includes(route.method) ? "accounts:write" : "accounts:read",
      );
    },
  );
  it.each(cases(all.filter(isAdmin)))(
    "%s is closed to a non-administrator",
    async (_, route) => {
      const { access, calls } = signedIn();
      access.administrator.mockRejectedValue(
        new ApplicationFailure("forbidden"),
      );
      const response = await run(route, { headers: credentials });
      expect(response.status).toBe(403);
      expect(calls).toEqual([]);
    },
  );
});

describe("request bodies", () => {
  it.each(cases(cookieRoutes.filter(readsJsonBody)))(
    "%s refuses malformed JSON without reaching a use case",
    async (_, route) => {
      const { calls } = signedIn();
      const response = await run(route, {
        headers: { cookie: sessionCookie },
        body: "{not json",
      });
      expect(response.status).toBe(400);
      expect(calls).toEqual([]);
    },
  );
  it.each(cases(cookieRoutes.filter(readsJsonBody)))(
    "%s refuses a body that does not declare JSON",
    async (_, route) => {
      const { calls } = signedIn();
      const response = await run(route, {
        headers: { cookie: sessionCookie, "content-type": "text/plain" },
      });
      expect(response.status).toBe(400);
      expect(calls).toEqual([]);
    },
  );
});
/** Mutations that act on the address alone: their request carries no JSON document to validate. */
function readsJsonBody(route: RouteHandler) {
  if (!mutations.includes(route.method) || uploadRoute(route)) return false;
  return !bodyless.has(label(route));
}

describe("tokened API scopes", () => {
  const required: Record<string, (typeof tokenScopes)[number]> = {
    "/api/v1/accounts": "accounts",
    "/api/v1/balances": "accounts",
    "/api/v1/transactions": "ledger",
    "/api/v1/categories": "ledger",
    "/api/v1/cards": "cards",
    "/api/v1/budgets": "planning",
    "/api/v1/agenda": "planning",
    "/api/v1/net-worth": "investments",
    "/api/v1/portfolio": "investments",
  };
  it("declares the scope of every route", () => {
    expect(Object.keys(required).sort()).toEqual(
      tokenRoutes.map(({ path }) => path).sort(),
    );
  });
  it.each(cases(tokenRoutes))(
    "%s refuses a token holding every other scope",
    async (_, route) => {
      const { access, calls } = signedIn();
      access.tokenScopes.mockResolvedValue(
        tokenScopes.filter((scope) => scope !== required[route.path]),
      );
      const response = await run(route, { headers: credentials });
      expect(response.status).toBe(403);
      expect(calls).toEqual([]);
    },
  );
  it.each(cases(tokenRoutes))(
    "%s answers a token with only its own scope, wrapped in data",
    async (_, route) => {
      const { access } = signedIn(() => ({ synthetic: true }));
      access.tokenScopes.mockResolvedValue([required[route.path]!]);
      const response = await run(route, { headers: credentials });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { synthetic: true } });
    },
  );
  it.each([
    ["no header", {}],
    ["a cookie alone", { cookie: sessionCookie }],
    ["another scheme", { authorization: "Basic dmludGlsaGE6eA==" }],
    ["an empty bearer", { authorization: "Bearer " }],
    ["two values", { authorization: "Bearer one two" }],
  ])("refuses %s before composing the application", async (_, headers) => {
    signedIn();
    const route = tokenRoutes[0]!;
    const response = await run(route, { headers });
    expect(response.status).toBe(401);
    expect(compose).not.toHaveBeenCalled();
  });
  it("keeps the contract document public and free of data", async () => {
    const route = all.find(isPublicContract)!;
    const response = await run(route);
    expect(response.status).toBe(200);
    expect(compose).not.toHaveBeenCalled();
    expect((await response.json()).paths).toBeDefined();
  });
});

describe("MCP endpoint", () => {
  const route = (method: string) =>
    all.find((item) => isMcp(item) && item.method === method)!;
  const rpc = (body: unknown) => ({
    headers: credentials,
    body: JSON.stringify(body),
  });
  it.each(["GET", "DELETE"])(
    "%s is refused: the server keeps no session",
    async (method) => {
      const response = await run(route(method));
      expect(response.status).toBe(405);
      expect(response.headers.get("allow")).toBe("POST");
    },
  );
  it("requires a token", async () => {
    anonymous();
    const response = await run(route("POST"), {
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(response.status).toBe(401);
  });
  it("acknowledges a notification with no body", async () => {
    signedIn();
    const response = await run(
      route("POST"),
      rpc({ jsonrpc: "2.0", method: "notifications/initialized" }),
    );
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
  });
  it("lists only the tools the token's scopes allow", async () => {
    const { access } = signedIn();
    access.tokenScopes.mockResolvedValue(["cards"]);
    const response = await run(
      route("POST"),
      rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    );
    const { result } = await response.json();
    expect(result.tools.length).toBeGreaterThan(0);
    expect(result.tools.map((tool: { name: string }) => tool.name)).not.toEqual(
      expect.arrayContaining(["list_accounts"]),
    );
  });
  it("refuses malformed JSON as a client error", async () => {
    signedIn();
    const response = await run(route("POST"), {
      headers: credentials,
      body: "{not json",
    });
    expect(response.status).toBe(400);
  });
  it("hides an unexpected failure", async () => {
    compose.mockRejectedValue(new Error("secret"));
    const response = await run(
      route("POST"),
      rpc({ jsonrpc: "2.0", id: 1, method: "ping" }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});
