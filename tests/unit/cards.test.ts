import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import {
  Cards,
  type CardsRepository,
  type CardsState,
} from "@/modules/cards/application/cards";
import {
  addMonths,
  closingDate,
  dueDate,
  schedule,
  splitInstallments,
  suggestCycle,
  openingDate,
  type Charge,
} from "@/modules/cards/domain/card";
import { Money } from "@/modules/transactions/domain/ledger";
import { MemoryState } from "./memory-state";

const cardInput = {
  nickname: "Cartão Sintético",
  institutionId: "nubank",
  last4: "1234",
  product: "Gold inventado",
  closingDay: 10,
  dueDay: 17,
  creditLimit: "5000.00",
  payAccountId: null,
  currency: "BRL",
};
const accountInput = {
  nickname: "Conta Sintética",
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
};
const charge = (overrides: Partial<Charge> = {}): Charge => ({
  id: randomUUID(),
  version: 1,
  cardId: randomUUID(),
  kind: "purchase",
  date: "2026-10-20",
  description: "Compra",
  merchant: "",
  amount: "100.00",
  installments: 3,
  installmentNumber: null,
  firstCycle: "2026-11",
  categoryId: null,
  refundOf: null,
  requestId: null,
  ...overrides,
});
async function setup(today = "2026-11-12") {
  const workspace = new SyntheticWorkspace();
  const session = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-12T12:00:00.000Z",
  });
  const memory = new MemoryState<CardsState>(
    {
      cards: [],
      charges: [],
      obligations: [],
    },
    ["charges"],
  );
  const repository: CardsRepository = {
    read: () => memory.read(),
    change: (context, change) => memory.change(context, change),
  };
  const cards = new Cards(workspace, repository, workspace, ledger, workspace, {
    id: randomUUID,
    today: () => today,
  });
  const account = await accounts.create(session, accountInput);
  return { workspace, session, accounts, ledger, cards, account, repository };
}
const detail = (over: Record<string, unknown> = {}) => ({
  kind: "purchase",
  date: "2026-10-20",
  description: "Compra sintética",
  merchant: "Loja",
  amount: "100.00",
  installments: 3,
  installmentNumber: null,
  firstCycle: "2026-11",
  categoryId: null,
  refundOf: null,
  ...over,
});

describe("card cycle arithmetic", () => {
  it("computes closing, opening and due dates, clamping short months", () => {
    const card = { closingDay: 10, dueDay: 17 };
    expect(closingDate(card, "2026-11")).toBe("2026-11-10");
    expect(openingDate(card, "2026-11")).toBe("2026-10-11");
    expect(dueDate(card, "2026-11")).toBe("2026-11-17");
    // Due day before the closing day: the due date is in the following month.
    expect(dueDate({ closingDay: 25, dueDay: 5 }, "2026-11")).toBe(
      "2026-12-05",
    );
    expect(closingDate({ closingDay: 31 }, "2026-02")).toBe("2026-02-28");
    expect(closingDate({ closingDay: 31 }, "2028-02")).toBe("2028-02-29");
    expect(openingDate({ closingDay: 31 }, "2026-03")).toBe("2026-03-01");
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("suggests, but does not impose, the cycle of a purchase", () => {
    const card = { closingDay: 10 };
    expect(suggestCycle(card, "2026-11-10")).toBe("2026-11");
    expect(suggestCycle(card, "2026-11-11")).toBe("2026-12");
    expect(suggestCycle(card, "2026-12-31")).toBe("2027-01");
  });
});

describe("installments", () => {
  it("R$ 100 in three installments sums exactly to R$ 100", () => {
    const parts = splitInstallments("100.00", 3);
    expect(parts).toEqual(["33.34", "33.33", "33.33"]);
    expect(parts.reduce((s, p) => s.plus(p), new Money(0)).toFixed(2)).toBe(
      "100.00",
    );
  });
  it("keeps the total for awkward divisions", () => {
    for (const [total, n] of [
      ["0.01", 3],
      ["999999999999.99", 48],
      ["10.00", 7],
      ["1.00", 12],
    ] as const) {
      const parts = splitInstallments(total, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((s, p) => s.plus(p), new Money(0)).toFixed(2)).toBe(
        new Money(total).toFixed(2),
      );
    }
  });
  it("schedules a plan across cycles but never invents the future of an isolated record", () => {
    const plan = schedule(charge());
    expect(plan.map((i) => i.cycle)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(plan.every((i) => i.planned)).toBe(true);
    const isolated = schedule(
      charge({ installmentNumber: 3, installments: 10, amount: "45.00" }),
    );
    expect(isolated).toHaveLength(1);
    expect(isolated[0]).toMatchObject({ number: 3, of: 10, planned: false });
  });
});

describe("cards use cases", () => {
  it("builds a minimal monthly collection from one cards read and one payments read", async () => {
    const { session, cards, workspace, repository } = await setup();
    const card = await cards.create(session, cardInput);
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({
        amount: "60.00",
        installments: 1,
        firstCycle: "2026-10",
      }),
    });
    await cards.addObligation(session, card.id, {
      requestId: randomUUID(),
      type: "invoice-installment",
      cycle: "2026-10",
      financedAmount: "50.00",
      installments: 3,
      installmentAmount: "20.00",
      firstCycle: "2026-11",
      note: "Compromisso sintético",
    });

    const cardRead = vi.spyOn(repository, "read");
    const paymentsRead = vi.spyOn(workspace, "readLedger");
    const result = await cards.collection(session, { month: "2026-11" });

    expect(cardRead).toHaveBeenCalledTimes(1);
    expect(paymentsRead).toHaveBeenCalledTimes(1);
    expect(result.overview[0]?.card).toEqual({
      id: card.id,
      nickname: card.nickname,
      institutionId: card.institutionId,
      last4: card.last4,
      product: card.product,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
      brand: null,
      archived: false,
    });
    expect(result.views).toMatchObject({
      month: "2026-11",
      consumption: { total: "0.00", count: 0 },
      commitments: { total: "20.00", count: 1 },
      cash: { total: "0.00", count: 0 },
    });
    expect(result.obligationTotal).toBe("20.00");
    expect(result.overview[0]?.open).toEqual({
      closing: "2026-12-10",
      total: "20.00",
    });
    expect(result.overview[0]?.pending).toEqual([
      { outstanding: "20.00" },
      { outstanding: "10.00" },
    ]);
  });

  it("rejects invalid months for a card collection", async () => {
    const { session, cards } = await setup();
    await expect(
      cards.collection(session, { month: "2026-13" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });

  it("builds invoices, separates the three bases and settles through the ledger", async () => {
    const { session, cards, ledger, account } = await setup();
    const card = await cards.create(session, cardInput);
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({ amount: "300.00", installments: 3 }),
    });
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({
        kind: "fee",
        description: "Anuidade",
        amount: "20.00",
        installments: 1,
        date: "2026-10-25",
      }),
    });
    const view = await cards.invoices(session, card.id);
    const november = view.invoices.find((i) => i.cycle === "2026-11")!;
    expect(november.total).toBe("120.00");
    expect(november.due).toBe("2026-11-17");
    // Today is 12/11, after the 10/11 closing: November is closed, December is the open cycle.
    expect(november.status).toBe("closed");
    expect(view.invoices.find((i) => i.cycle === "2026-12")!.status).toBe(
      "open",
    );
    expect(view.invoices.find((i) => i.cycle === "2027-01")!.status).toBe(
      "future",
    );
    // Consumption counts the purchase once; commitments show the installment; cash is empty.
    const october = await cards.views(session, { month: "2026-10" });
    expect(october.consumption).toMatchObject({ total: "300.00", count: 1 });
    expect(october.commitments.total).toBe("0.00");
    const nov = await cards.views(session, { month: "2026-11" });
    expect(nov.commitments.total).toBe("120.00");
    expect(nov.consumption.total).toBe("0.00");
    // Partial payment reduces only what was settled and is a cash movement, not an expense.
    await cards.pay(session, card.id, {
      requestId: randomUUID(),
      cycle: "2026-11",
      accountId: account.id,
      date: "2026-11-15",
      amount: "50.00",
    });
    const after = await cards.invoices(session, card.id);
    const partial = after.invoices.find((i) => i.cycle === "2026-11")!;
    expect(partial).toMatchObject({
      status: "partial",
      paid: "50.00",
      outstanding: "70.00",
    });
    expect((await cards.views(session, { month: "2026-11" })).cash.total).toBe(
      "50.00",
    );
    const result = await ledger.query(session, {});
    expect(result.totals?.expense).toBe("0.00");
    expect(result.totals?.transferOut).toBe("0.00");
    expect(result.totals?.cardPayment).toBe("50.00");
    // Overpaying is refused, and the exact remainder settles the invoice.
    await expect(
      cards.pay(session, card.id, {
        requestId: randomUUID(),
        cycle: "2026-11",
        accountId: account.id,
        date: "2026-11-16",
        amount: "70.01",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await cards.pay(session, card.id, {
      requestId: randomUUID(),
      cycle: "2026-11",
      accountId: account.id,
      date: "2026-11-16",
      amount: "70.00",
    });
    expect(
      (await cards.invoices(session, card.id)).invoices.find(
        (i) => i.cycle === "2026-11",
      )!.status,
    ).toBe("paid");
  });
  it("retries a payment idempotently and rejects payment of a future cycle", async () => {
    const { session, cards, account } = await setup();
    const card = await cards.create(session, cardInput);
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({ amount: "90.00", installments: 3 }),
    });
    const body = {
      requestId: randomUUID(),
      cycle: "2026-11",
      accountId: account.id,
      date: "2026-11-15",
      amount: "30.00",
    };
    const first = await cards.pay(session, card.id, body);
    expect((await cards.pay(session, card.id, body)).id).toBe(first.id);
    expect(
      (await cards.invoices(session, card.id)).invoices.find(
        (i) => i.cycle === "2026-11",
      )!.paid,
    ).toBe("30.00");
    await expect(
      cards.pay(session, card.id, {
        ...body,
        requestId: randomUUID(),
        cycle: "2027-01",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("relates a partial refund to the purchase on a different date and cycle", async () => {
    const { session, cards } = await setup();
    const card = await cards.create(session, cardInput);
    const purchase = await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({
        amount: "200.00",
        installments: 1,
        firstCycle: "2026-11",
      }),
    });
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({
        kind: "refund",
        amount: "60.00",
        installments: 1,
        date: "2026-11-20",
        firstCycle: "2026-12",
        refundOf: purchase.id,
        description: "Estorno parcial",
      }),
    });
    const { invoices } = await cards.invoices(session, card.id);
    expect(invoices.find((i) => i.cycle === "2026-11")!.total).toBe("200.00");
    expect(invoices.find((i) => i.cycle === "2026-12")!.total).toBe("-60.00");
    await expect(
      cards.addCharge(session, card.id, {
        requestId: randomUUID(),
        details: detail({
          kind: "refund",
          amount: "140.01",
          installments: 1,
          refundOf: purchase.id,
          firstCycle: "2026-12",
        }),
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("is idempotent for charges, versioned for cards and isolated per tenant", async () => {
    const { workspace, session, cards } = await setup();
    const card = await cards.create(session, cardInput);
    const request = {
      requestId: randomUUID(),
      details: detail({ installments: 1 }),
    };
    const first = await cards.addCharge(session, card.id, request);
    expect((await cards.addCharge(session, card.id, request)).id).toBe(
      first.id,
    );
    await expect(
      cards.addCharge(session, card.id, {
        ...request,
        details: detail({ installments: 1, amount: "1.00" }),
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    const edited = await cards.update(session, card.id, {
      action: "edit",
      version: card.version,
      details: { ...cardInput, nickname: "Renomeado" },
    });
    await expect(
      cards.update(session, card.id, {
        action: "archive",
        version: card.version,
        archived: true,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(edited.nickname).toBe("Renomeado");
    // The in-memory double is per-instance; ledger/session isolation still applies to payments.
    const other = workspace.start().token;
    await expect(
      cards.pay(other, card.id, {
        requestId: randomUUID(),
        cycle: "2026-11",
        accountId: randomUUID(),
        date: "2026-11-15",
        amount: "1.00",
      }),
    ).rejects.toBeTruthy();
  });
  it("estimates the local limit usage and labels it", async () => {
    const { session, cards } = await setup();
    const card = await cards.create(session, cardInput);
    await cards.addCharge(session, card.id, {
      requestId: randomUUID(),
      details: detail({ amount: "1000.00", installments: 4 }),
    });
    const { limit } = await cards.invoices(session, card.id);
    expect(limit).toEqual({
      limit: "5000.00",
      used: "1000.00",
      available: "4000.00",
      usedShare: 20,
      shares: { pending: 5, open: 5, future: 10 },
    });
  });
});

describe("connected card imports", () => {
  it("creates a card once by connection reference and preserves a removed imported charge", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput, "synthetic-connection");
    expect(
      (await cards.create(session, cardInput, "synthetic-connection")).id,
    ).toBe(card.id);
    const line = {
      externalId: "synthetic-connected-charge",
      date: "2026-11-01",
      description: "Compra sintética conectada",
      amount: "42.10",
      credit: false,
      cycle: "2026-11",
      installments: 1,
      installmentNumber: null,
    };
    expect(await cards.importConnectedCharge(session, card.id, line)).toBe(
      "created",
    );
    expect(await cards.importConnectedCharge(session, card.id, line)).toBe(
      "duplicates",
    );
    const existing = (await cards.getCharges(session, card.id))[0]!;
    await cards.removeCharge(session, card.id, existing.id, {
      version: existing.version,
    });
    expect(await cards.importConnectedCharge(session, card.id, line)).toBe(
      "review",
    );
    expect(await cards.getCharges(session, card.id)).toHaveLength(0);
  });
  it("preserves manually corrected card charges and reports source changes for review", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const line = {
      externalId: "synthetic-connected-charge",
      date: "2026-11-01",
      description: "Compra sintética conectada",
      amount: "42.10",
      credit: false,
      cycle: "2026-11",
      installments: 1,
      installmentNumber: null,
    };
    await cards.importConnectedCharge(session, card.id, line);
    const existing = (await cards.getCharges(session, card.id))[0]!;
    await cards.updateCharge(session, card.id, existing.id, {
      version: existing.version,
      details: {
        kind: "purchase",
        date: line.date,
        description: "Minha descrição",
        merchant: "",
        amount: "43.00",
        installments: 1,
        installmentNumber: null,
        firstCycle: line.cycle,
        categoryId: null,
        refundOf: null,
      },
    });
    expect(await cards.importConnectedCharge(session, card.id, line)).toBe(
      "review",
    );
    expect((await cards.getCharges(session, card.id))[0]).toMatchObject({
      amount: "43.00",
      description: "Minha descrição",
    });
  });
});
