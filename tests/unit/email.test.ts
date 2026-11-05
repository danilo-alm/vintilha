import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ApplicationFailure } from "@/modules/access/application/access";
import { WorkerAccess } from "@/modules/jobs/application/access";
import {
  EmailDeliveryFailure,
  type EmailConnector,
} from "@/modules/connectors/ports";
import {
  EmailDelivery,
  EmailDispatch,
  TransactionalEmails,
  type EmailClaim,
  type EmailOutbox,
} from "@/modules/email/application/email";
import {
  decideAfterFailure,
  emailMaxAttempts,
  retryDelaySeconds,
} from "@/modules/email/domain/policy";
import {
  emailContent,
  emailRequest,
  renderEmail,
} from "@/modules/email/domain/templates";
import { formatEmail } from "@/adapters/email/render";

const owner = { tenantId: randomUUID(), actorId: randomUUID() };
const valid = {
  template: "diagnostic",
  locale: "pt-BR",
  to: { address: "pessoa@vintilha.example", name: "Pessoa Sintética" },
  params: {},
  idempotencyKey: "diagnostic-1",
};

describe("request contract", () => {
  it("accepts only a catalogued template with its own parameters", () => {
    expect(emailRequest.safeParse(valid).success).toBe(true);
    for (const invalid of [
      { ...valid, template: "livre" },
      { ...valid, params: { link: "https://x.invalid/?token=abc" } },
      { ...valid, locale: "fr" },
      { ...valid, to: { address: "sem-arroba" } },
      { ...valid, to: { address: "a@b.example", name: "a\r\nBcc: x" } },
      { ...valid, idempotencyKey: "" },
      { ...valid, html: "<b>livre</b>" },
      { ...valid, subject: "livre" },
    ])
      expect(emailRequest.safeParse(invalid).success).toBe(false);
  });
  it("has no field where a caller could write its own subject or body", () => {
    expect(Object.keys(emailRequest.parse(valid)).sort()).toEqual([
      "idempotencyKey",
      "locale",
      "params",
      "template",
      "to",
    ]);
  });
});

describe("rendering", () => {
  it("renders both catalogs from the real messages, in the requested language", () => {
    const pt = formatEmail({ ...valid, template: "diagnostic" } as never);
    const en = formatEmail({
      ...valid,
      template: "diagnostic",
      locale: "en",
    } as never);
    expect(pt.subject).toBe("Vintilha: teste de envio");
    expect(en.subject).toBe("Vintilha: delivery test");
    expect(pt.text).not.toEqual(en.text);
    expect(pt.html).toContain('lang="pt-BR"');
    expect(en.html).toContain('lang="en"');
  });
  it("escapes what a translation or parameter could inject", () => {
    const rendered = renderEmail("pt-BR", {
      subject: "<assunto>",
      heading: "<script>x</script>",
      body: 'a&b "c"',
    });
    expect(rendered.subject).toBe("<assunto>");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(rendered.html).toContain("a&amp;b &quot;c&quot;");
    expect(rendered.text).toContain("<script>x</script>");
  });
});

describe("retry policy", () => {
  it("backs off exponentially and bounds the wait", () => {
    expect([1, 2, 3, 4].map((n) => retryDelaySeconds(n, null))).toEqual([
      30, 120, 480, 1920,
    ]);
    expect(retryDelaySeconds(30, null)).toBe(3600);
  });
  it("honours a longer wait the provider asked for, never a shorter one", () => {
    expect(retryDelaySeconds(1, 300)).toBe(300);
    expect(retryDelaySeconds(2, 5)).toBe(120);
  });
  it.each([
    ["rate-limited", 1, { action: "retry", ambiguous: false }],
    ["provider-unavailable", 1, { action: "retry", ambiguous: true }],
    ["timeout", 1, { action: "retry", ambiguous: true }],
    ["network", 1, { action: "retry", ambiguous: true }],
    ["invalid-request", 1, { action: "fail", retryable: false }],
    ["duplicate-request", 1, { action: "fail", retryable: false }],
    ["authentication", 1, { action: "fail", retryable: true }],
    ["account-blocked", 1, { action: "fail", retryable: true }],
  ] as const)("decides %s at attempt %i", (code, attempts, expected) => {
    expect(
      decideAfterFailure(code, { attempts, ambiguous: false }, null),
    ).toMatchObject(expected);
  });
  it("stops at the limit: nothing retries forever", () => {
    expect(
      decideAfterFailure(
        "rate-limited",
        { attempts: emailMaxAttempts, ambiguous: false },
        null,
      ),
    ).toEqual({ action: "fail", retryable: true });
    expect(
      decideAfterFailure(
        "timeout",
        { attempts: emailMaxAttempts, ambiguous: false },
        null,
      ),
    ).toEqual({ action: "fail", retryable: false });
  });
  it("never allows a manual repeat once an earlier attempt may have been accepted", () => {
    expect(
      decideAfterFailure(
        "rate-limited",
        { attempts: emailMaxAttempts, ambiguous: true },
        null,
      ),
    ).toEqual({ action: "fail", retryable: false });
    expect(
      decideAfterFailure(
        "authentication",
        { attempts: 2, ambiguous: true },
        null,
      ),
    ).toEqual({ action: "fail", retryable: false });
  });
});

function outboxDouble(overrides: Partial<EmailOutbox> = {}) {
  const claim: EmailClaim = {
    id: randomUUID(),
    attemptId: randomUUID(),
    attempts: 1,
    ambiguous: false,
    content: JSON.stringify({
      template: valid.template,
      locale: valid.locale,
      to: valid.to,
      params: valid.params,
    }),
  };
  const outbox = {
    enqueue: vi.fn(async () => ({
      id: "stored",
      state: "queued" as const,
      created: true,
    })),
    claim: vi.fn(async () => claim as EmailClaim | null),
    accept: vi.fn(async () => {}),
    retry: vi.fn(async () => {}),
    fail: vi.fn(async () => {}),
    ...overrides,
  } satisfies EmailOutbox;
  return { outbox: outbox as typeof outbox & EmailOutbox, claim };
}
const connectorDouble = (send: EmailConnector["send"]): EmailConnector => ({
  id: "email",
  configured: true,
  status: async () => ({ available: true }),
  sender: async () => null,
  send,
});
const access = () =>
  new WorkerAccess(owner, "email.send", { verify: async () => {} });

describe("requesting", () => {
  it("authorizes, then stores the validated request and never calls a provider", async () => {
    const { outbox } = outboxDouble();
    const requests = new TransactionalEmails(access(), outbox);
    await expect(requests.request(undefined, valid)).resolves.toEqual({
      id: "stored",
      state: "queued",
      created: true,
    });
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: owner.tenantId }),
      expect.objectContaining({ kind: "diagnostic" }),
    );
  });
  it("refuses a caller without authorization before touching the outbox", async () => {
    const { outbox } = outboxDouble();
    const denied = new TransactionalEmails(
      new WorkerAccess(owner, "reports.pdf", { verify: async () => {} }),
      outbox,
    );
    await expect(denied.request(undefined, valid)).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
  it("refuses an invalid request as invalid", async () => {
    const { outbox } = outboxDouble();
    await expect(
      new TransactionalEmails(access(), outbox).request(undefined, {
        ...valid,
        template: "livre",
      }),
    ).rejects.toEqual(new ApplicationFailure("invalid"));
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });
});

describe("delivering", () => {
  const deliver = (outbox: EmailOutbox, connector: EmailConnector) =>
    new EmailDelivery(access(), outbox, connector, (content) => ({
      subject: "s",
      html: "h",
      text: `t:${content.template}`,
    })).deliver(randomUUID());
  it("records acceptance with the provider id, sending the claim id as reference", async () => {
    const { outbox, claim } = outboxDouble();
    const send = vi.fn(async () => ({ providerMessageId: "p-1" }));
    await expect(deliver(outbox, connectorDouble(send))).resolves.toBe(
      "accepted",
    );
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: claim.id,
        category: "diagnostic",
        to: valid.to,
      }),
    );
    expect(outbox.accept).toHaveBeenCalledWith(expect.anything(), claim, "p-1");
  });
  it("does not claim anything while the provider is not configured", async () => {
    const { outbox } = outboxDouble();
    const connector: EmailConnector = {
      ...connectorDouble(vi.fn()),
      configured: false,
    };
    await expect(deliver(outbox, connector)).resolves.toBe("held");
    expect(outbox.claim).not.toHaveBeenCalled();
  });
  it("does not record a provider failure when only the commit failed", async () => {
    const { outbox } = outboxDouble({
      accept: vi.fn(async () => {
        throw new Error("Persistence unavailable");
      }),
    });
    await expect(
      deliver(
        outbox,
        connectorDouble(async () => ({ providerMessageId: "p-1" })),
      ),
    ).rejects.toThrow("Persistence unavailable");
    expect(outbox.retry).not.toHaveBeenCalled();
    expect(outbox.fail).not.toHaveBeenCalled();
  });
  it("does nothing when another attempt owns the message", async () => {
    const send = vi.fn();
    const { outbox } = outboxDouble({ claim: vi.fn(async () => null) });
    await expect(deliver(outbox, connectorDouble(send))).resolves.toBe(
      "skipped",
    );
    expect(send).not.toHaveBeenCalled();
  });
  it("schedules a transient failure, with its code and delay", async () => {
    const { outbox, claim } = outboxDouble();
    const result = await deliver(
      outbox,
      connectorDouble(async () => {
        throw new EmailDeliveryFailure("rate-limited", 300);
      }),
    );
    expect(result).toBe("retrying");
    expect(outbox.retry).toHaveBeenCalledWith(expect.anything(), claim, {
      code: "rate-limited",
      delaySeconds: 300,
      ambiguous: false,
    });
    expect(outbox.fail).not.toHaveBeenCalled();
  });
  it("marks an ambiguous attempt so it can never be repeated by hand", async () => {
    const { outbox, claim } = outboxDouble();
    await deliver(
      outbox,
      connectorDouble(async () => {
        throw new EmailDeliveryFailure("timeout");
      }),
    );
    expect(outbox.retry).toHaveBeenCalledWith(expect.anything(), claim, {
      code: "timeout",
      delaySeconds: 30,
      ambiguous: true,
    });
  });
  it("fails a permanent refusal at once", async () => {
    const { outbox, claim } = outboxDouble();
    const result = await deliver(
      outbox,
      connectorDouble(async () => {
        throw new EmailDeliveryFailure("invalid-request");
      }),
    );
    expect(result).toBe("failed");
    expect(outbox.fail).toHaveBeenCalledWith(expect.anything(), claim, {
      code: "invalid-request",
      retryable: false,
    });
    expect(outbox.retry).not.toHaveBeenCalled();
  });
  it("treats an unexpected connector error as ambiguous, with a closed code only", async () => {
    const { outbox, claim } = outboxDouble();
    await deliver(
      outbox,
      connectorDouble(async () => {
        throw new Error("pessoa@vintilha.example segredo");
      }),
    );
    expect(outbox.retry).toHaveBeenCalledWith(expect.anything(), claim, {
      code: "network",
      delaySeconds: 30,
      ambiguous: true,
    });
    expect(JSON.stringify(vi.mocked(outbox.retry).mock.calls)).not.toContain(
      "segredo",
    );
  });
  it("gives up on stored content that no longer parses, without sending", async () => {
    const send = vi.fn();
    const claim: EmailClaim = {
      id: randomUUID(),
      attemptId: randomUUID(),
      attempts: 1,
      ambiguous: false,
      content: JSON.stringify({ template: "removido" }),
    };
    const { outbox } = outboxDouble({ claim: vi.fn(async () => claim) });
    await expect(deliver(outbox, connectorDouble(send))).resolves.toBe(
      "failed",
    );
    expect(send).not.toHaveBeenCalled();
    expect(outbox.fail).toHaveBeenCalledWith(expect.anything(), claim, {
      code: "content-unreadable",
      retryable: false,
    });
  });
  it("stored content is validated by the same contract as a request", () => {
    expect(emailContent.safeParse({ ...valid }).success).toBe(false);
    const content = { ...valid, idempotencyKey: undefined };
    expect(
      emailContent.safeParse(JSON.parse(JSON.stringify(content))).success,
    ).toBe(true);
  });
});

describe("dispatching", () => {
  const owners = [{ id: randomUUID(), attempts: 0, ...owner }];
  const operations = () => ({
    publish: vi.fn(async () => {}),
    sweep: vi.fn(async () => {}),
    due: vi.fn(async () => owners),
  });
  const verified = {
    address: "remetente@vintilha.example",
    senderVerified: true,
    domainVerified: true,
  };
  const variables = [{ name: "BREVO_API_KEY", present: true }];
  it("publishes the provider state and queues what is due", async () => {
    const store = operations();
    const enqueue = vi.fn(async () => {});
    const dispatch = new EmailDispatch(
      {
        ...connectorDouble(vi.fn()),
        sender: async () => verified,
      },
      store,
      enqueue,
      { provider: "Brevo", configuration: variables },
    );
    await dispatch.run();
    expect(store.publish).toHaveBeenCalledWith({
      provider: "Brevo",
      state: "operational",
      sender: verified,
      configuration: variables,
    });
    expect(store.sweep).toHaveBeenCalled();
    expect(enqueue).toHaveBeenCalledWith(owners[0]);
  });
  it("queues nothing and says so when the provider is not configured", async () => {
    const store = operations();
    const enqueue = vi.fn(async () => {});
    await new EmailDispatch(
      {
        ...connectorDouble(vi.fn()),
        status: async () => ({ available: false, reason: "not-configured" }),
      },
      store,
      enqueue,
      { provider: "Brevo", configuration: [] },
    ).run();
    expect(store.publish).toHaveBeenCalledWith(
      expect.objectContaining({ state: "not-configured", sender: null }),
    );
    expect(store.due).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
    expect(store.sweep).toHaveBeenCalled();
  });
  it("keeps trying to deliver when the provider check failed", async () => {
    const store = operations();
    const enqueue = vi.fn(async () => {});
    await new EmailDispatch(
      {
        ...connectorDouble(vi.fn()),
        status: async () => ({ available: false, reason: "provider-error" }),
      },
      store,
      enqueue,
      { provider: "Brevo", configuration: [] },
    ).run();
    expect(store.publish).toHaveBeenCalledWith(
      expect.objectContaining({ state: "failed" }),
    );
    expect(enqueue).toHaveBeenCalled();
  });
  it("checks the provider only once per interval", async () => {
    const store = operations();
    const status = vi.fn(async () => ({ available: true as const }));
    let now = 0;
    const dispatch = new EmailDispatch(
      { ...connectorDouble(vi.fn()), status },
      store,
      vi.fn(async () => {}),
      { provider: "Brevo", configuration: [] },
      () => now,
    );
    await dispatch.run();
    now += 60_000;
    await dispatch.run();
    expect(status).toHaveBeenCalledTimes(1);
    now += 5 * 60_000;
    await dispatch.run();
    expect(status).toHaveBeenCalledTimes(2);
  });
  it("retries the provider check on the next round if publishing failed", async () => {
    const store = operations();
    store.publish.mockRejectedValueOnce(new Error("db"));
    const status = vi.fn(async () => ({ available: true as const }));
    const dispatch = new EmailDispatch(
      { ...connectorDouble(vi.fn()), status },
      store,
      vi.fn(async () => {}),
      { provider: "Brevo", configuration: [] },
      () => 0,
    );
    await expect(dispatch.run()).rejects.toThrow();
    await dispatch.run();
    expect(status).toHaveBeenCalledTimes(2);
  });
});

describe("operator's diagnostic", () => {
  it("takes only an address and a language, and does not echo what it refuses", async () => {
    const { diagnosticInput } = await import("@/bootstrap/email-diagnostic");
    expect(diagnosticInput('{"to":"pessoa@vintilha.example"}')).toEqual({
      to: "pessoa@vintilha.example",
      locale: "pt-BR",
    });
    for (const raw of [
      "pessoa-sem-json",
      '{"to":"pessoa-invalida"}',
      '{"to":"a@b.example","subject":"livre"}',
    ])
      expect(() => diagnosticInput(raw)).toThrow(
        expect.objectContaining({
          message: expect.not.stringContaining("pessoa"),
        }),
      );
  });
  it("refuses production, as the worker does", async () => {
    const { requestDiagnostic } = await import("@/bootstrap/email-diagnostic");
    await expect(
      requestDiagnostic('{"to":"a@b.example"}', {
        NODE_ENV: "production",
        VINTILHA_APP_ENABLED: "true",
      } as NodeJS.ProcessEnv),
    ).rejects.toThrow("Private worker unavailable");
  });
});

describe("decoupling", () => {
  const sources = async () => {
    const { readdir, readFile } = await import("node:fs/promises");
    const entries = await readdir("src", {
      recursive: true,
      withFileTypes: true,
    });
    const files = entries
      .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
      .map((entry) => `${entry.parentPath}/${entry.name}`);
    return Promise.all(
      files.map(async (path) => ({ path, text: await readFile(path, "utf8") })),
    );
  };
  it("keeps every trace of the provider in its adapter and the composition", async () => {
    const vendor =
      /htmlContent|textContent|x-sib-|smtp\/email|api-key|senders\/domains/u;
    const offenders = (await sources())
      .filter(({ text }) => vendor.test(text))
      .map(({ path }) => path);
    expect(offenders).toEqual(["src/adapters/connectors/brevo-email.ts"]);
  });
  it("reads the provider's key only in the configuration", async () => {
    const offenders = (await sources())
      .filter(({ text }) => /BREVO_API_KEY/u.test(text))
      .map(({ path }) => path)
      .sort();
    expect(offenders).toEqual(["src/bootstrap/runtime-config.ts"]);
  });
  it("connects no product flow: only the worker and the diagnostic compose the pipeline", async () => {
    const pipeline =
      /@\/bootstrap\/email"|\.\/email"|modules\/email\/application\/email"|brevo-email"/u;
    const importers = (await sources())
      .filter(({ text }) => pipeline.test(text))
      .map(({ path }) => path)
      .sort();
    expect(importers).toEqual([
      "src/adapters/email/operations.ts",
      "src/adapters/email/outbox.ts",
      "src/adapters/email/panel.ts",
      "src/bootstrap/email-diagnostic.ts",
      "src/bootstrap/email.ts",
      "src/bootstrap/worker.ts",
      "src/modules/email/application/panel.ts",
    ]);
  });
  it("gives the web composition neither the connector nor a way to request", async () => {
    const { readFile } = await import("node:fs/promises");
    const web = await readFile("src/bootstrap/application.ts", "utf8");
    expect(web).not.toMatch(/emailRequests|emailDelivery|connectorForEmail/u);
    const compose = await readFile("compose.yaml", "utf8");
    const block = compose.slice(
      compose.indexOf("\n  web:"),
      compose.indexOf("\n  worker:"),
    );
    expect(block).not.toContain("email.env");
    expect(block).not.toContain("BREVO");
  });
});
