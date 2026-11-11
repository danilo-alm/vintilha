import { beforeEach, describe, expect, it, vi } from "vitest";

const { application } = vi.hoisted(() => ({ application: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/bootstrap/application", () => ({ application }));

import { GET } from "@/app/api/cards/[id]/page/route";
import { ApplicationFailure } from "@/modules/access/application/access";

const request = (cookie?: string) =>
  new Request("http://vintilha.test/api/cards/synthetic-card/page", {
    headers: cookie ? { cookie } : {},
  });
const context = { params: Promise.resolve({ id: "synthetic-card" }) };

beforeEach(() => application.mockReset());

describe("GET /api/cards/[id]/page", () => {
  it("requires a session and returns only active payment accounts and category labels", async () => {
    const authorize = vi.fn(async (cookie: string | undefined) => {
      if (!cookie) throw new ApplicationFailure("unauthenticated");
    });
    const invoices = vi.fn(async () => ({
      card: {
        id: "synthetic-card",
        nickname: "Cartão sintético",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 10,
        dueDay: 17,
        creditLimit: null,
        payAccountId: null,
        currency: "BRL",
        version: 2,
        archived: false,
        connectionReference: "private-reference",
        connectionImports: [
          { externalId: "private-external-id", chargeId: "synthetic-charge" },
        ],
      },
      invoices: [],
      limit: null,
      charges: [
        {
          id: "synthetic-charge",
          version: 1,
          cardId: "synthetic-card",
          kind: "purchase",
          date: "2026-11-10",
          description: "Compra sintética",
          merchant: "Loja sintética",
          amount: "12.50",
          installments: 1,
          installmentNumber: null,
          firstCycle: "2026-11",
          categoryId: null,
          refundOf: null,
          requestId: "private-request-id",
          externalId: "private-external-charge-id",
        },
      ],
      obligations: [],
      installmentCandidates: [],
      today: "2026-11-11",
    }));
    const list = vi.fn(async () => [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        archived: false,
        version: 2,
      },
      {
        id: "synthetic-archived",
        nickname: "Conta arquivada",
        archived: true,
        version: 3,
      },
    ]);
    const labels = vi.fn(async () => [
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
      },
      { id: "synthetic-tag", name: "Marcador sintético", type: "tag" },
    ]);
    application.mockResolvedValue({
      access: { authorize },
      cards: { invoices },
      accounts: { list },
      ledger: { labels },
    });

    expect((await GET(request(), context)).status).toBe(401);
    expect(invoices).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    expect(labels).not.toHaveBeenCalled();

    const response = await GET(request("synthetic-session=abc"), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body).toEqual({
      card: {
        id: "synthetic-card",
        nickname: "Cartão sintético",
        institutionId: null,
        last4: null,
        product: "",
        closingDay: 10,
        dueDay: 17,
        creditLimit: null,
        payAccountId: null,
        currency: "BRL",
        version: 2,
        archived: false,
      },
      invoices: [],
      limit: null,
      charges: [
        {
          id: "synthetic-charge",
          version: 1,
          cardId: "synthetic-card",
          kind: "purchase",
          date: "2026-11-10",
          description: "Compra sintética",
          merchant: "Loja sintética",
          amount: "12.50",
          installments: 1,
          installmentNumber: null,
          firstCycle: "2026-11",
          categoryId: null,
          refundOf: null,
        },
      ],
      obligations: [],
      installmentCandidates: [],
      today: "2026-11-11",
      accounts: [{ id: "synthetic-account", nickname: "Conta sintética" }],
      categories: [{ id: "synthetic-category", name: "Categoria sintética" }],
    });
    expect(body.charges[0]).not.toHaveProperty("externalId");
    expect(invoices).toHaveBeenCalledWith(
      "synthetic-session=abc",
      "synthetic-card",
    );
    expect(list).toHaveBeenCalledWith("synthetic-session=abc");
    expect(labels).toHaveBeenCalledWith("synthetic-session=abc");
  });
});
