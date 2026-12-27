import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PolpOpenFinanceConnector } from "@/adapters/connectors/polp-open-finance";
import { fakePolpTransport } from "../e2e/support/fake-polp";
let handler: (request: IncomingMessage, response: ServerResponse) => void;
const server = createServer((request, response) => handler(request, response));
let origin: string;
let connector: PolpOpenFinanceConnector;
const json = (response: ServerResponse, value: unknown, status = 200) => {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(value));
};
const page = (
  response: ServerResponse,
  data: unknown[],
  cursor: string | null = null,
) =>
  json(response, {
    data,
    meta: { next_cursor: cursor },
    links: { next: "https://evil.invalid/steal" },
  });
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error();
  origin = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});
beforeEach(() => {
  connector = new PolpOpenFinanceConnector(
    "sandbox",
    { clientId: "synthetic-client", clientSecret: "synthetic-secret" },
    fakePolpTransport(origin),
  );
});
const base = {
  id: "account",
  consent_id: "consent",
  type: "CONTA_DEPOSITO_A_VISTA",
  currency: "BRL",
  balance: null,
};
describe("Polp v2 loopback contract", () => {
  it("uses public institutions and sandbox-only authenticated resource paths, ignoring external links", async () => {
    const paths: string[] = [];
    handler = (request, response) => {
      paths.push(request.url!);
      if (request.url === "/api/v2/institutions") {
        expect(request.headers["x-api-secret"]).toBeUndefined();
        return page(
          response,
          [{ id: "bank", name: "Instituição sintética", type: "PERSONAL" }],
          "opaque/+?=",
        );
      }
      expect(request.headers["x-api-client"]).toBe("synthetic-client");
      expect(request.headers["x-api-secret"]).toBe("synthetic-secret");
      return page(response, [base]);
    };
    expect((await connector.institutions()).nextCursor).toBe("opaque/+?=");
    const resources = await connector.resources("consent", "accounts");
    expect(resources.data[0]).toMatchObject({
      // The code of the regulated type is not a name for people.
      name: "Conta corrente",
      externalId: "accounts:account",
      balance: null,
    });
    expect(paths).toEqual([
      "/api/v2/institutions",
      "/api/v2/sandbox/consents/consent/accounts",
    ]);
  });
  it("creates consent with explicitly chosen products, drops returned documents, errors and authorization URLs", async () => {
    let body: Record<string, unknown> = {};
    let version: unknown;
    handler = async (request, response) => {
      version = request.headers["x-consent-version"];
      let text = "";
      for await (const chunk of request) text += chunk;
      body = JSON.parse(text);
      expect(request.url).toBe("/api/v2/sandbox/consents");
      json(
        response,
        {
          data: {
            id: "consent",
            institution_id: "bank",
            status: "AUTHORISED",
            execution_status: "PARTIAL_SUCCESS",
            cpf: "synthetic-private-document",
            url_to_authenticate: "https://secret.invalid/token",
            error: { message: "secret" },
          },
        },
        201,
      );
    };
    const result = await connector.createConsent({
      institutionId: "bank",
      products: ["accounts", "investments"],
      cpf: "12345678900",
      ownerReference: "opaque-owner",
    });
    expect(body).toEqual({
      institution_id: "bank",
      products: ["ACCOUNT", "INVESTMENTS"],
      cpf: "12345678900",
      cliente_user_id: "opaque-owner",
    });
    expect(version).toBe("3");
    expect(result).toEqual({
      externalId: "consent",
      institutionId: "bank",
      status: "authorised",
      partial: true,
      awaitingResources: false,
      authorizationUrl: null,
    });
  });
  it.each([
    [
      "https://api.polp.com.br/c/Synthetic_token-1",
      "https://api.polp.com.br/c/Synthetic_token-1",
    ],
    ["https://evil.invalid/c/token", null],
    ["https://api.polp.com.br.evil.invalid/c/token", null],
    ["https://api.polp.com.br/other", null],
    ["javascript:alert(1)", null],
    [null, null],
  ])(
    "in production returns only the provider's own bank link (%s)",
    async (url, expected) => {
      const production = new PolpOpenFinanceConnector(
        "production",
        {
          clientId: "synthetic-client",
          clientSecret: "synthetic-secret",
          returnUrl: "https://vintilha.example/app/connections",
        },
        fakePolpTransport(origin),
      );
      let body: Record<string, unknown> = {};
      handler = async (request, response) => {
        let text = "";
        for await (const chunk of request) text += chunk;
        body = JSON.parse(text);
        expect(request.url).toBe("/api/v2/consents");
        json(response, {
          data: {
            id: "consent",
            institution_id: "bank",
            status: "AUTHORIZATION_STARTED",
            execution_status: null,
            url_to_authenticate: url,
          },
        });
      };
      expect(
        await production.createConsent({
          institutionId: "bank",
          products: ["accounts"],
          cpf: "12345678900",
          ownerReference: "opaque-owner",
        }),
      ).toMatchObject({ status: "pending", authorizationUrl: expected });
      expect(body.redirectUrl).toBe("https://vintilha.example/app/connections");
    },
  );
  it("offers only institutions able to authorize now, except in the sandbox", async () => {
    handler = (_request, response) =>
      page(response, [
        { id: "up", name: "A", type: "PERSONAL", status: "OPERATIONAL" },
        { id: "down", name: "B", type: "PERSONAL", status: "MAJOR_OUTAGE" },
      ]);
    const production = new PolpOpenFinanceConnector(
      "production",
      { clientId: "synthetic-client", clientSecret: "synthetic-secret" },
      fakePolpTransport(origin),
    );
    expect((await production.institutions()).data.map((i) => i.id)).toEqual([
      "up",
    ]);
    expect((await connector.institutions()).data).toHaveLength(2);
  });
  it("normalizes exact financial strings and drops personal counterparty identifiers", async () => {
    handler = (_request, response) =>
      page(response, [
        {
          id: "tx",
          account_id: "account",
          transaction_name: "Compra Sintética",
          transaction_date_time: "2026-11-01T12:00:00Z",
          credit_debit_type: "DEBITO",
          transaction_amount: { amount: "999999999999.99", currency: "BRL" },
          partie_cnpj_cpf: "do-not-return",
          counterparty: { tax_id: "do-not-return" },
        },
      ]);
    const result = await connector.transactions({
      externalId: "accounts:account",
      kind: "account",
      currency: "BRL",
    } as never);
    expect(result.data[0]).toMatchObject({
      amount: "999999999999.99",
      date: "2026-11-01",
      status: "posted",
    });
    expect(JSON.stringify(result)).not.toContain("do-not-return");
  });
  it.each([123.45, "1e3", "NaN", "12,34"])(
    "rejects invalid decimal transport %s without rounding or leaking",
    async (amount) => {
      handler = (_request, response) =>
        page(response, [
          {
            ...base,
            balance: { available_amount: { amount, currency: "BRL" } },
          },
        ]);
      await expect(
        connector.resources("consent", "accounts"),
      ).rejects.toMatchObject({ code: "invalid-response" });
    },
  );
  it("rejects a foreign consent or resource even with a valid external ID", async () => {
    handler = (_request, response) =>
      page(response, [{ ...base, consent_id: "foreign-consent" }]);
    await expect(
      connector.resources("consent", "accounts"),
    ).rejects.toMatchObject({ code: "invalid-response" });
  });
  it.each([
    [401, "authentication"],
    [402, "plan-restricted"],
    [409, "consent-conflict"],
    [429, "rate-limited"],
    [500, "provider-unavailable"],
    [404, "not-found"],
  ] as const)("maps HTTP %s to sanitized %s", async (status, code) => {
    handler = (_request, response) => {
      response.setHeader("Retry-After", "120");
      json(response, { message: "secret-key-and-financial-payload" }, status);
    };
    await expect(connector.consent("consent")).rejects.toMatchObject({
      code,
      message: `Open Finance failure: ${code}`,
      retryAfterSeconds: 120,
    });
  });
  it("validates the documented DELETE confirmation before reporting revocation complete", async () => {
    let deleted = false;
    handler = (request, response) => {
      if (request.method === "DELETE") {
        deleted = true;
        return json(response, { message: "Consentimento revogado." });
      }
      json(response, {
        data: {
          id: "consent",
          institution_id: "bank",
          status: deleted ? "REVOKED" : "AUTHORISED",
        },
      });
    };
    await expect(connector.revoke("consent")).resolves.toBeUndefined();
  });
  it("stays usable and reports unconfigured without a transport call when a credential is absent", async () => {
    const unavailable = new PolpOpenFinanceConnector(
      "sandbox",
      { clientId: "synthetic", clientSecret: null },
      () => {
        throw new Error("Must not request");
      },
    );
    expect(await unavailable.status()).toEqual({
      available: false,
      reason: "not-configured",
    });
    await expect(unavailable.consent("consent")).rejects.toMatchObject({
      code: "authentication",
    });
  });
  it("recovers only the consent matching its opaque local reference and never returns other owners", async () => {
    handler = (_request, response) =>
      page(response, [
        {
          id: "foreign",
          institution_id: "other-bank",
          cliente_user_id: "other-owner",
          cpf: "never-return",
          status: "AUTHORISED",
        },
        {
          id: "recovered",
          institution_id: "bank",
          cliente_user_id: "local-reference",
          cpf: "never-return",
          status: "AUTHORISED",
          execution_status: "SUCCESS",
        },
      ]);
    expect(await connector.findConsent("local-reference")).toEqual({
      externalId: "recovered",
      institutionId: "bank",
      status: "authorised",
      partial: false,
      awaitingResources: false,
    });
    expect(await connector.findConsent("unknown-owner")).toBeNull();
  });
  it("normalizes fund quantities and movements without inventing absent costs", async () => {
    handler = (request, response) => {
      if (request.url!.includes("/transactions"))
        return page(response, [
          {
            id: "application",
            fund_id: "fund",
            type: "ENTRADA",
            transaction_type: "APLICACAO",
            transaction_conversion_date: "2026-11-01",
            transaction_quota_quantity: "10.12345678",
            transaction_quota_price: { amount: "100.123456", currency: "BRL" },
            transaction_gross_value: { amount: "1013.60", currency: "BRL" },
          },
        ]);
      return page(response, [
        {
          id: "fund",
          consent_id: "consent",
          name: "Fundo sintético",
          balance: {
            quota_quantity: "10.12345678",
            reference_date: "2026-11-01",
            gross_amount: { amount: "1013.60", currency: "BRL" },
            quota_gross_price_value: { amount: "100.123456", currency: "BRL" },
          },
        },
      ]);
    };
    const resources = await connector.resources(
      "consent",
      "investments",
      JSON.stringify({ index: 2, cursor: null }),
    );
    expect(resources.data[0]).toMatchObject({
      kind: "investment",
      quantity: "10.12345678",
      balance: "1013.60",
      unitPrice: "100.123456",
    });
    const transactions = await connector.transactions(resources.data[0]!);
    expect(transactions.data[0]).toMatchObject({
      review: true,
      investment: {
        type: "buy",
        quantity: "10.12345678",
        unitPrice: "100.123456",
        costs: null,
      },
    });
  });
  it("maps pending credit-card sentinels without duplicating a posted transaction ID", async () => {
    let pending = true;
    handler = (_request, response) =>
      page(response, [
        {
          id: "stable-card-tx",
          credit_card_id: "card",
          transaction_name: "Compra sintética",
          transaction_date_time: "2026-11-01T12:00:00Z",
          credit_debit_type: "DEBITO",
          transaction_type: "PAGAMENTO",
          brazilian_amount: { amount: "12.34", currency: "BRL" },
          bill_post_date: pending ? "0001-01-01" : "2026-11-02",
          bill_forecast_date: "2026-11",
        },
      ]);
    const card = {
      externalId: "credit-cards:card",
      kind: "card",
      currency: "BRL",
    } as const;
    const first = await connector.transactions(card as never);
    pending = false;
    const next = await connector.transactions(card as never);
    expect(first.data[0]).toMatchObject({
      externalId: "stable-card-tx",
      status: "pending",
      cycle: "2026-11",
    });
    expect(next.data[0]).toMatchObject({
      externalId: "stable-card-tx",
      status: "posted",
      cycle: "2026-11",
    });
  });
});
