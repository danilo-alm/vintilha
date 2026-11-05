import { describe, expect, it, vi } from "vitest";
import { BrevoEmailConnector } from "@/adapters/connectors/brevo-email";
import { connectorForEmail } from "@/bootstrap/email";
import {
  ConfigurationFailure,
  databaseConfiguration,
  emailConfiguration,
} from "@/bootstrap/runtime-config";
import { EmailDeliveryFailure } from "@/modules/connectors/ports";

// Everything here is synthetic. `fetcher` is a double: no test reaches the provider.
const apiKey = "xkeysib-synthetic-secret-value";
const config = {
  apiKey,
  baseUrl: "https://brevo.invalid/v3",
  sender: { address: "remetente@vintilha.example", name: "Vintilha" },
  replyTo: null,
};
const message = {
  reference: "11111111-1111-4111-8111-111111111111",
  category: "diagnostic",
  to: { address: "pessoa@vintilha.example", name: "Pessoa Sintética" },
  subject: "Assunto sintético",
  html: "<p>Corpo sintético</p>",
  text: "Corpo sintético",
};
const respond = (
  status: number,
  body: unknown = {},
  headers: Record<string, string> = {},
) => vi.fn(async () => new Response(JSON.stringify(body), { status, headers }));
async function failureOf(work: Promise<unknown>) {
  const error = await work.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(EmailDeliveryFailure);
  return error as EmailDeliveryFailure;
}

describe("BrevoEmailConnector.send", () => {
  it("posts the documented payload with the key only in the api-key header", async () => {
    const fetcher = respond(201, { messageId: "<id@relay.invalid>" });
    const connector = new BrevoEmailConnector(config, fetcher);
    await expect(connector.send(message)).resolves.toEqual({
      providerMessageId: "<id@relay.invalid>",
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://brevo.invalid/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(new Headers(init.headers).get("api-key")).toBe(apiKey);
    const body = JSON.parse(String(init.body));
    expect(body).toEqual({
      sender: { email: "remetente@vintilha.example", name: "Vintilha" },
      to: [{ email: "pessoa@vintilha.example", name: "Pessoa Sintética" }],
      subject: "Assunto sintético",
      htmlContent: "<p>Corpo sintético</p>",
      textContent: "Corpo sintético",
      tags: ["diagnostic"],
      headers: { IdempotencyKey: message.reference },
    });
    expect(String(init.body)).not.toContain(apiKey);
  });
  it("treats any 2xx as accepted, even when the provider sends no id", async () => {
    const connector = new BrevoEmailConnector(
      config,
      vi.fn(async () => new Response("not json", { status: 202 })),
    );
    await expect(connector.send(message)).resolves.toEqual({
      providerMessageId: null,
    });
  });
  it.each([
    [400, "invalid_parameter", "invalid-request"],
    [400, "missing_parameter", "invalid-request"],
    [400, "not_enough_credits", "account-blocked"],
    [400, "account_under_validation", "account-blocked"],
    [400, "permission_denied", "authentication"],
    [400, "unauthorized", "authentication"],
    [400, "duplicate_request", "duplicate-request"],
    [401, "unauthorized", "authentication"],
    [402, "not_enough_credits", "account-blocked"],
    [403, "permission_denied", "authentication"],
    [404, "document_not_found", "invalid-request"],
    [406, "not_acceptable", "invalid-request"],
    [429, "too_many_requests", "rate-limited"],
    [500, "internal", "provider-unavailable"],
    [503, "", "provider-unavailable"],
  ])("maps %i %s to %s", async (status, code, expected) => {
    const connector = new BrevoEmailConnector(
      config,
      respond(status, { code, message: "detalhe do fornecedor" }),
    );
    expect((await failureOf(connector.send(message))).code).toBe(expected);
  });
  it("keeps no vendor text, recipient or key in the failure", async () => {
    const connector = new BrevoEmailConnector(
      config,
      respond(400, {
        code: "invalid_parameter",
        message: `pessoa@vintilha.example ${apiKey} Corpo sintético`,
      }),
    );
    const failure = await failureOf(connector.send(message));
    const everything = `${failure.message} ${failure.stack} ${JSON.stringify(failure)} ${String(failure.cause)}`;
    for (const secret of ["pessoa@vintilha.example", apiKey, "Corpo sintético"])
      expect(everything).not.toContain(secret);
  });
  it("reads the wait from the relative rate-limit reset and bounds it", async () => {
    const after = async (reset: string) =>
      (
        await failureOf(
          new BrevoEmailConnector(
            config,
            respond(429, {}, { "x-sib-ratelimit-reset": reset }),
          ).send(message),
        )
      ).retryAfterSeconds;
    await expect(after("120")).resolves.toBe(120);
    await expect(after("999999")).resolves.toBe(3600);
    await expect(after("-4")).resolves.toBeNull();
    await expect(after("soon")).resolves.toBeNull();
  });
  it("tells a timeout from a lost connection, both without the cause", async () => {
    const timeout = new BrevoEmailConnector(
      config,
      vi.fn(async () => {
        throw new DOMException("x", "TimeoutError");
      }),
    );
    expect((await failureOf(timeout.send(message))).code).toBe("timeout");
    const lost = new BrevoEmailConnector(
      config,
      vi.fn(async () => {
        throw new TypeError(`fetch failed ${apiKey}`);
      }),
    );
    const failure = await failureOf(lost.send(message));
    expect(failure.code).toBe("network");
    expect(`${failure.message} ${String(failure.cause)}`).not.toContain(apiKey);
  });
  it("drops a recipient name longer than the provider accepts", async () => {
    const fetcher = respond(201);
    const connector = new BrevoEmailConnector(config, fetcher);
    await expect(
      connector.send({
        ...message,
        to: { ...message.to, name: "x".repeat(71) },
      }),
    ).resolves.toEqual({ providerMessageId: null });
    // Brevo limits names to 70 characters: the name is optional, so it is dropped instead.
    const body = JSON.parse(
      String(
        (fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body,
      ),
    );
    expect(body.to).toEqual([{ email: "pessoa@vintilha.example" }]);
  });
});

describe("BrevoEmailConnector status and sender", () => {
  const routed = (senders: unknown, domains: unknown) =>
    vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith("/senders")
        ? new Response(JSON.stringify(senders), { status: 200 })
        : new Response(JSON.stringify(domains), { status: 200 }),
    );
  it("is available only when the provider answered", async () => {
    await expect(
      new BrevoEmailConnector(config, respond(200, { senders: [] })).status(),
    ).resolves.toEqual({ available: true });
    await expect(
      new BrevoEmailConnector(config, respond(401)).status(),
    ).resolves.toEqual({ available: false, reason: "provider-error" });
    await expect(
      new BrevoEmailConnector(
        config,
        vi.fn(async () => {
          throw new Error("offline");
        }),
      ).status(),
    ).resolves.toEqual({ available: false, reason: "provider-error" });
  });
  it("reports sender and domain verification from the documented fields", async () => {
    const connector = new BrevoEmailConnector(
      config,
      routed(
        { senders: [{ email: "REMETENTE@vintilha.example", active: true }] },
        {
          domains: [
            {
              domain_name: "vintilha.example",
              authenticated: true,
              verified: true,
            },
          ],
          total_pages: 1,
        },
      ),
    );
    await expect(connector.sender()).resolves.toEqual({
      address: "remetente@vintilha.example",
      senderVerified: true,
      domainVerified: true,
    });
  });
  it("requires both domain flags, and an inactive or absent sender is not verified", async () => {
    const connector = new BrevoEmailConnector(
      config,
      routed(
        { senders: [{ email: "remetente@vintilha.example", active: false }] },
        {
          domains: [
            {
              domain_name: "vintilha.example",
              authenticated: false,
              verified: true,
            },
          ],
          total_pages: 1,
        },
      ),
    );
    await expect(connector.sender()).resolves.toMatchObject({
      senderVerified: false,
      domainVerified: false,
    });
  });
  it("answers unknown, not false, for pages it did not read or a failed call", async () => {
    const partial = new BrevoEmailConnector(
      config,
      routed({ senders: [] }, { domains: [], total_pages: 3 }),
    );
    await expect(partial.sender()).resolves.toMatchObject({
      senderVerified: false,
      domainVerified: null,
    });
    const failing = new BrevoEmailConnector(config, respond(500));
    await expect(failing.sender()).resolves.toEqual({
      address: "remetente@vintilha.example",
      senderVerified: null,
      domainVerified: null,
    });
  });
});

describe("email configuration", () => {
  const valid = {
    EMAIL_PROVIDER: "brevo",
    BREVO_API_KEY: apiKey,
    EMAIL_FROM_ADDRESS: "remetente@vintilha.example",
    EMAIL_FROM_NAME: "Vintilha",
  };
  it("is off without a provider, and says so", () => {
    expect(emailConfiguration({})).toEqual({ provider: "none" });
    expect(emailConfiguration({ BREVO_API_KEY: apiKey })).toEqual({
      provider: "none",
    });
  });
  it("defaults to the official endpoint", () => {
    expect(emailConfiguration(valid)).toEqual({
      provider: "brevo",
      apiKey,
      baseUrl: "https://api.brevo.com/v3",
      sender: { address: "remetente@vintilha.example", name: "Vintilha" },
      replyTo: null,
    });
  });
  it.each([
    [{ BREVO_API_KEY: "" }, "BREVO_API_KEY"],
    [{ EMAIL_FROM_ADDRESS: "sem-arroba" }, "EMAIL_FROM_ADDRESS"],
    [{ EMAIL_FROM_NAME: "a\r\nBcc: x@y.example" }, "EMAIL_FROM_NAME"],
    [{ EMAIL_FROM_NAME: "x".repeat(71) }, "EMAIL_FROM_NAME"],
    [{ EMAIL_REPLY_TO: "nope" }, "EMAIL_REPLY_TO"],
    [{ BREVO_API_BASE_URL: "http://brevo.invalid/v3" }, "BREVO_API_BASE_URL"],
    [{ EMAIL_PROVIDER: "outro" }, "EMAIL_PROVIDER"],
  ])("names the invalid variable without its value: %j", (patch, variable) => {
    const result = emailConfiguration({ ...valid, ...patch });
    expect(result).toEqual({ provider: "invalid", variables: [variable] });
    expect(JSON.stringify(result)).not.toContain(apiKey);
  });
  it("accepts plain HTTP only for a loopback test double", () => {
    expect(
      emailConfiguration({
        ...valid,
        BREVO_API_BASE_URL: "http://127.0.0.1:9999/v3",
      }),
    ).toMatchObject({ baseUrl: "http://127.0.0.1:9999/v3" });
  });
  it("refuses the provider key in the web process, where nothing needs it", () => {
    const database = { DATABASE_URL: "postgresql://u:p@db.invalid/app" };
    expect(() =>
      databaseConfiguration("web", { ...database, BREVO_API_KEY: apiKey }),
    ).toThrow(ConfigurationFailure);
    expect(() =>
      databaseConfiguration("worker", { ...database, BREVO_API_KEY: apiKey }),
    ).not.toThrow();
  });
});

describe("connector composition", () => {
  it("never pretends: an absent or invalid configuration reports not-configured and cannot send", async () => {
    for (const env of [
      {},
      { EMAIL_PROVIDER: "brevo" },
      { EMAIL_PROVIDER: "brevo", BREVO_API_KEY: apiKey },
    ]) {
      const connector = connectorForEmail(env);
      expect(connector.configured).toBe(false);
      await expect(connector.status()).resolves.toEqual({
        available: false,
        reason: "not-configured",
      });
      await expect(connector.sender()).resolves.toBeNull();
      await expect(connector.send(message)).rejects.toMatchObject({
        code: "serviceUnavailable",
      });
    }
  });
  it("uses the Brevo adapter only with a complete configuration", () => {
    expect(
      connectorForEmail({
        EMAIL_PROVIDER: "brevo",
        BREVO_API_KEY: apiKey,
        EMAIL_FROM_ADDRESS: "remetente@vintilha.example",
        EMAIL_FROM_NAME: "Vintilha",
      }),
    ).toBeInstanceOf(BrevoEmailConnector);
  });
});
