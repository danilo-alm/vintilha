import { describe, expect, it } from "vitest";
import { cardDetailPage } from "@/modules/cards/read-models/cards";

describe("card detail screen", () => {
  it("returns only active payment accounts and category labels, without provider fields", () => {
    const view = {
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
    };
    const accounts = [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        institutionId: "bb",
        type: "checking",
        archived: false,
        version: 2,
      },
      {
        id: "synthetic-archived",
        nickname: "Conta arquivada",
        archived: true,
        version: 3,
      },
    ];
    const labels = [
      {
        id: "synthetic-category",
        name: "Categoria sintética",
        type: "category",
        icon: "food",
      },
      { id: "synthetic-tag", name: "Marcador sintético", type: "tag" },
    ];
    const body = JSON.parse(
      JSON.stringify(
        cardDetailPage(view as never, accounts as never, labels as never),
      ),
    );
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
      accounts: [
        {
          id: "synthetic-account",
          nickname: "Conta sintética",
          institutionId: "bb",
          type: "checking",
        },
      ],
      categories: [
        {
          id: "synthetic-category",
          name: "Categoria sintética",
          type: "category",
          icon: "food",
        },
      ],
    });
    expect(body.charges[0]).not.toHaveProperty("externalId");
  });
});
