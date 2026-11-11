import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/ledger/entries/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request(
    "http://vintilha.test/api/ledger/entries/synthetic-entry/page?back=accountId%3D00000000-0000-4000-8000-000000000001%26fromAccountId%3D00000000-0000-4000-8000-000000000001%26accountView%3Dexpense",
    { headers: cookie ? { cookie } : {} },
  );
const context = { params: Promise.resolve({ id: "synthetic-entry" }) };

beforeEach(() => application.mockReset());

describe("GET /api/ledger/entries/[id]/page", () => {
  it("authorizes the detail, preserves safe return context and excludes unrelated record data", async () => {
    const authorize = vi.fn(async (cookie?: string) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
      return { actorId: cookie, tenantId: cookie };
    });
    const readOrder: string[] = [];
    const entry = {
      id: "synthetic-entry",
      tenantId: "synthetic-tenant-a",
      version: 4,
      kind: "expense",
      amount: "12.50",
      currency: "BRL",
      accountId: "00000000-0000-4000-8000-000000000001",
      destinationAccountId: null,
      date: "2026-11-10",
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      direction: null,
      description: "Compra de teste sintética",
      payee: "Mercado sintético",
      notes: "Observação sintética",
      categoryId: "synthetic-category",
      tagIds: [],
      status: "posted",
      splits: null,
      cardPayment: null,
      reconciliationId: null,
      ruleId: null,
      mergedFrom: null,
      mergedEnd: null,
      origin: {
        original: {
          description: "Descrição original sintética",
          payee: "Nome original sintético",
          privateReference: "must-not-leave-server",
        },
      },
      history: [{ version: 3, amount: "999.99" }],
      connectionReference: "external-secret-reference",
    };
    const get = vi.fn(async (_cookie: string, id: string) => {
      readOrder.push(`entry:${id}`);
      return entry;
    });
    const accountList = vi.fn(async () => {
      readOrder.push("accounts");
      return [
        {
          id: entry.accountId,
          nickname: "Conta sintética",
          institutionId: "bb",
          currency: "BRL",
          archived: false,
          version: 1,
          connectionReference: "account-private-ref",
        },
      ];
    });
    const labels = vi.fn(async () => {
      readOrder.push("labels");
      return [
        {
          id: "synthetic-category",
          name: "Categoria sintética",
          type: "category",
          icon: "food",
          parentId: null,
          version: 2,
        },
      ];
    });
    const rates = vi.fn(async () => {
      readOrder.push("rates");
      return [];
    });
    const attachments = vi.fn(async () => {
      readOrder.push("attachments");
      return [
        {
          id: "synthetic-file",
          fileName: "recibo-sintetico.pdf",
          contentType: "application/pdf",
          size: 2048,
          storageKey: "private-storage-object",
        },
      ];
    });
    const transferMatches = vi.fn(async () => {
      readOrder.push("matches");
      return [];
    });
    application.mockResolvedValue({
      access: { authorize },
      ledger: { get, labels, rates, transferMatches },
      accounts: { list: accountList },
      attachments: { list: attachments },
    });

    expect((await GET(request(), context)).status).toBe(401);
    expect(get).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.backHref).toBe(
      "/app/accounts/00000000-0000-4000-8000-000000000001?view=expense",
    );
    expect(body.entry).toMatchObject({
      id: "synthetic-entry",
      version: 4,
      description: "Compra de teste sintética",
      reconciliationId: false,
      origin: {
        original: {
          description: "Descrição original sintética",
          payee: "Nome original sintético",
        },
      },
    });
    expect(body.legs).toEqual([
      {
        accountId: entry.accountId,
        date: "2026-11-10",
        amount: "-12.50",
        currency: "BRL",
        converted: {
          value: "-12.50",
          rate: "1",
          rateDate: "2026-11-10",
          source: null,
        },
      },
    ]);
    expect(body.files).toEqual([
      {
        id: "synthetic-file",
        fileName: "recibo-sintetico.pdf",
        contentType: "application/pdf",
        size: 2048,
      },
    ]);
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("must-not-leave-server");
    expect(serialized).not.toContain("999.99");
    expect(serialized).not.toContain("external-secret-reference");
    expect(serialized).not.toContain("private-storage-object");
    expect(readOrder).toEqual([
      "entry:synthetic-entry",
      "accounts",
      "labels",
      "rates",
      "attachments",
      "matches",
    ]);
  });
});
