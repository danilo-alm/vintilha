import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/accounts/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request(
    "http://vintilha.test/api/accounts/synthetic-account/page?view=pending",
    {
      headers: cookie ? { cookie } : {},
    },
  );
const context = { params: Promise.resolve({ id: "synthetic-account" }) };

beforeEach(() => application.mockReset());

describe("GET /api/accounts/[id]/page", () => {
  it("requires a session, preserves the account filter and projects only the visible history", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
    });
    const entries = Array.from({ length: 21 }, (_, index) => ({
      id: `synthetic-entry-${index}`,
      kind: "expense",
      amount: "12.50",
      currency: "BRL",
      accountId: "synthetic-account",
      destinationAccountId: null,
      date: "2026-11-10",
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      description: `Movimento sintético ${index}`,
      payee: "Loja sintética",
      categoryId: null,
      tagIds: [],
      status: "pending",
      direction: "out",
      splits: [
        {
          id: "private-split",
          categoryId: "synthetic-category",
          amount: "12.50",
          note: "private note",
        },
      ],
      cardPayment: null,
      reconciliationId: null,
      version: 5,
      history: [{ version: 4, details: { amount: "private-history-value" } }],
      origin: { original: { description: "private source details" } },
    }));
    const accounts = [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: null,
        type: "checking",
        currency: "BRL",
        favorite: false,
        maskedIdentifier: null,
        archived: false,
        version: 2,
        sortOrder: 1,
      },
    ];
    const summary = {
      accountId: "synthetic-account",
      status: "calculated",
      reference: {
        date: "2026-11-01",
        amount: "100.00",
        note: "synthetic",
        version: 2,
        recordedAt: "2026-11-01",
      },
      balance: "87.50",
      currency: "BRL",
      presentation: "87.50",
      movementsCounted: 1,
      movementsBeforeReference: 0,
      pendingCount: 1,
      pendingAmount: "12.50",
      latestMovement: "2026-11-10",
    };
    const query = vi.fn(async (_cookie: string, input: unknown) => {
      expect(input).toEqual({
        accountId: "synthetic-account",
        status: "pending",
      });
      return {
        entries,
        evidence: [
          {
            entryId: "synthetic-entry-0",
            accountId: "synthetic-account",
            date: "2026-11-10",
            amount: "12.50",
            kind: "expense",
            currency: "BRL",
          },
        ],
        pending: [
          {
            entryId: "synthetic-entry-0",
            accountId: "synthetic-account",
            date: "2026-11-10",
            amount: "12.50",
            kind: "expense",
            currency: "BRL",
          },
        ],
        unconverted: [],
        filters: { accountId: "synthetic-account", status: "pending" },
      };
    });
    const labels = vi.fn(async () => [
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
        icon: "home",
        parentId: null,
        version: 7,
      },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      accounts: {
        get: vi.fn(async () => accounts[0]),
        list: vi.fn(async () => accounts),
      },
      balances: { summary: vi.fn(async () => summary) },
      ledger: { query, labels },
      reconciliations: {
        list: vi.fn(async () => [
          { id: "synthetic-reconciliation", status: "open" },
        ]),
      },
    });

    expect((await GET(request(), context)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.view).toBe("pending");
    expect(body.summary).toEqual({
      balance: "87.50",
      presentation: "87.50",
      reference: {
        date: "2026-11-01",
        amount: "100.00",
        note: "synthetic",
        version: 2,
      },
      movementsCounted: 1,
      pendingCount: 1,
      pendingAmount: "12.50",
      latestMovement: "2026-11-10",
      movementsBeforeReference: 0,
      currency: "BRL",
      statement: null,
    });
    expect(body.summary).not.toHaveProperty("accountId");
    expect(body.summary).not.toHaveProperty("status");
    expect(body.entryCount).toBe(21);
    expect(body.result.entries).toHaveLength(20);
    expect(body.result.entries[0]).toEqual({
      id: "synthetic-entry-0",
      kind: "expense",
      amount: "12.50",
      currency: "BRL",
      accountId: "synthetic-account",
      destinationAccountId: null,
      date: "2026-11-10",
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      description: "Movimento sintético 0",
      payee: "Loja sintética",
      categoryId: null,
      tagIds: [],
      status: "pending",
      direction: "out",
      splits: [{ categoryId: "synthetic-category" }],
      cardPayment: false,
      reconciliationId: false,
    });
    expect(JSON.stringify(body)).not.toContain("private-history-value");
    expect(JSON.stringify(body)).not.toContain("private-split");
    expect(JSON.stringify(body)).not.toContain("private source details");
    expect(body.accounts).toEqual([
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: null,
        currency: "BRL",
        archived: false,
      },
    ]);
    expect(body.labels).toEqual([
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
        icon: "home",
        parentId: null,
      },
    ]);
    expect(body.openReconciliationId).toBe("synthetic-reconciliation");
  });
});
