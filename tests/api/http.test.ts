import { beforeEach, describe, expect, it, vi } from "vitest";

const { compose, requestHeaders, redirect, notFound } = vi.hoisted(() => ({
  compose: vi.fn(),
  requestHeaders: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("not-found");
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application: compose }));
vi.mock("next/headers", () => ({ headers: requestHeaders }));
vi.mock("next/navigation", () => ({ redirect, notFound }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "pt-BR",
  getTranslations: async () => (key: string) => `[${key}]`,
}));

import { noLimits } from "@/modules/limits/limits";
import { failureResponse, json, readJson } from "@/entrypoints/http";
import {
  privateAccount,
  privateEntry,
  privateHttp,
  privatePage,
} from "@/entrypoints/application";
import { sessionOwner } from "@/adapters/identity/request-session";
import { identityPage } from "@/entrypoints/identity";
import {
  fileResponse,
  reportToCsv,
  reportToPdf,
} from "@/entrypoints/reports-export";
import { ApplicationFailure } from "@/modules/access/application/access";
import type { ReportDocument } from "@/modules/reports/application/reports";

const jsonRequest = (body: string, type = "application/json") =>
  new Request("http://vintilha.test/x", {
    method: "POST",
    headers: { "content-type": type },
    body,
  });

describe("readJson", () => {
  it("parses a document within the limit", async () => {
    expect(await readJson(jsonRequest('{"a":1}'))).toEqual({ a: 1 });
  });
  it("accepts a charset on the content type", async () => {
    expect(
      await readJson(jsonRequest("[]", "application/json; charset=utf-8")),
    ).toEqual([]);
  });
  it("accepts exactly the limit and refuses one byte more", async () => {
    const body = `"${"x".repeat(8)}"`;
    expect(await readJson(jsonRequest(body), body.length)).toBe("x".repeat(8));
    await expect(
      readJson(jsonRequest(body), body.length - 1),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("counts bytes, not characters", async () => {
    const body = '"çãé"';
    await expect(
      readJson(jsonRequest(body), body.length),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("keeps multi-byte characters split across chunks intact", async () => {
    const bytes = new TextEncoder().encode('"ação"');
    const stream = new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    });
    const request = new Request("http://vintilha.test/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(await readJson(request)).toBe("ação");
  });
  it.each([
    ["text/plain", '{"a":1}'],
    ["application/json", "{oops"],
    ["application/json", ""],
  ])("refuses %s with body %j", async (type, body) => {
    await expect(readJson(jsonRequest(body, type))).rejects.toMatchObject({
      code: "invalid",
    });
  });
  it("refuses a request with no body", async () => {
    const request = new Request("http://vintilha.test/x", {
      headers: { "content-type": "application/json" },
    });
    await expect(readJson(request)).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("the session of one request", () => {
  const owner = { tenantId: "tenant", actorId: "actor" };
  const person = (check: () => Promise<typeof owner>) => {
    const take = vi.fn(async () => {});
    compose.mockResolvedValue({
      access: { authorize: () => sessionOwner("cookie", check) },
      limits: { take },
    });
    return take;
  };
  const read = (operation: () => Promise<Response>) =>
    privateHttp(new Request("http://vintilha.test/api/x"), false, operation);

  it("answers when it is still valid at the end, counting the request once", async () => {
    const check = vi.fn(async () => owner);
    const take = person(check);
    const response = await read(async () => {
      for (let i = 0; i < 5; i++) await sessionOwner("cookie", check);
      return json({ balance: "1.00" });
    });
    expect(response.status).toBe(200);
    expect(check).toHaveBeenCalledTimes(2);
    expect(take).toHaveBeenCalledTimes(1);
  });
  it("answers nothing when it was revoked while the data was read", async () => {
    let revoked = false;
    person(async () => {
      if (revoked) throw new ApplicationFailure("unauthenticated");
      return owner;
    });
    const response = await read(async () => {
      revoked = true;
      return json({ balance: "1.00" });
    });
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("1.00");
  });
});

describe("responses", () => {
  it("never lets financial JSON be cached", () => {
    const response = json({ ok: true }, 201);
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("gives no detail of an unexpected error", async () => {
    const response = failureResponse(new Error("pg: password failed"));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
  it("serves files as private, undetectable downloads", () => {
    const response = fileResponse("a,b", "text/csv", "relatorio.csv");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="relatorio.csv"',
    );
  });
  it("can show a file inline", () => {
    expect(
      fileResponse(new Uint8Array([1]), "image/png", "a.png", true).headers.get(
        "content-disposition",
      ),
    ).toBe('inline; filename="a.png"');
  });
  it.each([
    ['nota"; filename="evil.html', "nota__ filename__evil.html"],
    ["a\r\nSet-Cookie: x=1.pdf", "a__Set-Cookie_ x_1.pdf"],
    ["../../etc/passwd", ".._.._etc_passwd"],
  ])("cannot inject headers through the file name %j", (name, safe) => {
    expect(
      fileResponse("x", "text/plain", name).headers.get("content-disposition"),
    ).toBe(`attachment; filename="${safe}"`);
  });
});

describe("report documents", () => {
  const document: ReportDocument = {
    type: "cash-flow",
    from: "2026-10-01",
    to: "2026-10-31",
    currency: "BRL",
    basis: "cash",
    accountNames: [],
    generatedAt: "2026-11-01T12:00:00.000Z",
    limitations: ["unconverted"],
    sections: [
      {
        key: "summary",
        columns: ["metric", "amount"],
        rows: [
          [
            { kind: "text", value: "income" },
            { kind: "money", value: "1234.50" },
          ],
          [
            { kind: "text", value: "expense" },
            { kind: "money", value: null },
          ],
        ],
      },
    ],
  } as unknown as ReportDocument;
  it("states period, currency, basis and limitations on the PDF", async () => {
    const pdf = await reportToPdf(document, 3);
    expect(pdf.title).toContain("[versionNumber]");
    expect(pdf.meta.join("\n")).toContain("01/10/2026 - 31/10/2026");
    expect(pdf.meta.join("\n")).toContain("BRL");
    expect(pdf.meta.join("\n")).toContain("[noAccounts]");
    expect(pdf.meta.join("\n")).toContain("[limitation_unconverted]");
  });
  it("prints a missing value as a dash, never as zero (D-37 stays visual)", async () => {
    const pdf = await reportToPdf(document, 1);
    const [income, expense] = pdf.sections[0]!.rows;
    expect(income![1]).toMatch(/1\.234,50/u);
    expect(expense![1]).toBe("-");
  });
  it("translates the CSV through the active locale", async () => {
    expect(await reportToCsv(document)).toContain("[section_summary]");
  });
});

describe("private page guard", () => {
  const authorize = vi.fn(),
    identity = vi.fn(),
    get = vi.fn();
  const member = {
    role: "participant",
    mustChangePassword: false,
    blocked: false,
  };
  beforeEach(() => {
    vi.clearAllMocks();
    requestHeaders.mockResolvedValue(
      new Headers({ cookie: "synthetic-session=abc" }),
    );
    identity.mockResolvedValue(member);
    authorize.mockResolvedValue({});
    get.mockResolvedValue({ id: "item" });
    compose.mockResolvedValue({
      limits: noLimits,
      access: { identity, authorize },
      accounts: { get },
      ledger: { get },
    });
  });
  it("hands a member the application and their cookie", async () => {
    const app = await privatePage();
    expect(app.cookie).toBe("synthetic-session=abc");
    expect(authorize).toHaveBeenCalledWith(
      "synthetic-session=abc",
      "accounts:read",
    );
  });
  it("sends an anonymous visitor to login", async () => {
    identity.mockRejectedValue(new ApplicationFailure("unauthenticated"));
    await expect(privatePage()).rejects.toThrow("redirect:/login");
  });
  it("keeps the administrator out of financial pages", async () => {
    identity.mockResolvedValue({ ...member, role: "administrator" });
    await expect(privatePage()).rejects.toThrow("redirect:/admin");
    expect(authorize).not.toHaveBeenCalled();
  });
  it("sends a pending password change to its page first", async () => {
    identity.mockResolvedValue({ ...member, mustChangePassword: true });
    await expect(privatePage()).rejects.toThrow("redirect:/change-password");
  });
  it("does not disguise an infrastructure failure as a logout", async () => {
    identity.mockRejectedValue(new Error("database down"));
    await expect(privatePage()).rejects.toThrow("database down");
    expect(redirect).not.toHaveBeenCalled();
  });
  it.each([
    ["account", privateAccount],
    ["entry", privateEntry],
  ])("answers 404 for a %s of no one's or another tenant", async (_, load) => {
    get.mockRejectedValue(new ApplicationFailure("notFound"));
    await expect(load("other-tenant")).rejects.toThrow("not-found");
  });
  it.each([
    ["account", privateAccount],
    ["entry", privateEntry],
  ])("does not turn other %s failures into 404", async (_, load) => {
    get.mockRejectedValue(new ApplicationFailure("conflict"));
    await expect(load("id")).rejects.toMatchObject({ code: "conflict" });
    expect(notFound).not.toHaveBeenCalled();
  });
  it("lets an administrator page refuse a participant", async () => {
    await expect(identityPage(true)).rejects.toThrow("redirect:/app");
  });
  it("lets an administrator page admit its owner", async () => {
    identity.mockResolvedValue({ ...member, role: "administrator" });
    await expect(identityPage(true)).resolves.toMatchObject({
      account: { role: "administrator" },
    });
  });
  it("keeps the administrator with a pending password out of the admin area", async () => {
    identity.mockResolvedValue({
      ...member,
      role: "administrator",
      mustChangePassword: true,
    });
    await expect(identityPage(true)).rejects.toThrow(
      "redirect:/change-password",
    );
  });
  it("sends an anonymous visitor of an identity page to login", async () => {
    identity.mockRejectedValue(new ApplicationFailure("unauthenticated"));
    await expect(identityPage()).rejects.toThrow("redirect:/login");
  });
});
