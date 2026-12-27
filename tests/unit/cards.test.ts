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
  settledCycles,
  cycleDueIn,
  openingDate,
  type Charge,
} from "@/modules/cards/domain/card";
import { cardDebtAt } from "@/modules/cards/read-models/cards";
import { Money } from "@/modules/transactions/domain/ledger";
import { MemoryState, memoryRepository } from "./memory-state";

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
  const repository: CardsRepository = memoryRepository(memory, workspace);
  const cards = new Cards(workspace, repository, workspace, workspace, {
    id: randomUUID,
    today: () => today,
    now: () => "2026-11-12T12:00:00.000Z",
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

type Statement = Parameters<Cards["importConnectedStatement"]>[2];
const send = (
  cards: Cards,
  session: string,
  cardId: string,
  ...lines: Statement["lines"][number][]
) => cards.importConnectedStatement(session, cardId, { lines, complete: true });
describe("connected card imports", () => {
  const connected = (
    externalId: string,
    extra: Partial<Statement["lines"][number]> = {},
  ) => ({
    externalId,
    date: "2026-11-01",
    description: "Compra sintética conectada",
    amount: "42.10",
    credit: false,
    cycle: "2026-11",
    installments: 1,
    installmentNumber: null,
    ...extra,
  });
  it("follows the bank's subject until the person chooses a category", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const home = randomUUID();
    const laptop = randomUUID();
    const mine = randomUUID();
    const read = async () => cards.getCharges(session, card.id);
    const sent = (categoryId: string, bankCategory?: string) =>
      send(
        cards,
        session,
        card.id,
        connected("a", { categoryId, bankCategory }),
      );
    await sent(home);
    // Imported before the code was kept: the first answer with it sorts the purchase again.
    expect(await sent(laptop, "08020000")).toEqual(["updated"]);
    expect((await read())[0]!.categoryId).toBe(laptop);
    // The same subject never moves it back, even if its category here changed.
    expect(await sent(home, "08020000")).toEqual(["duplicates"]);
    expect((await read())[0]!.categoryId).toBe(laptop);
    const [charge] = await read();
    await cards.updateCharge(session, card.id, charge!.id, {
      version: charge!.version,
      details: {
        kind: "purchase",
        date: charge!.date,
        description: charge!.description,
        merchant: "",
        amount: charge!.amount,
        installments: 1,
        installmentNumber: null,
        firstCycle: charge!.firstCycle,
        categoryId: mine,
        refundOf: null,
      },
    });
    expect(await sent(home, "17000000")).toEqual(["duplicates"]);
    expect((await read())[0]!.categoryId).toBe(mine);
  });
  it("keeps two equal purchases that the bank lists apart", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    expect(
      await send(cards, session, card.id, connected("a"), connected("b")),
    ).toEqual(["created", "created"]);
  });
  const part = (
    number: number,
    cycle: string,
    extra: Partial<Statement["lines"][number]> = {},
  ) =>
    connected(`${cycle}-${number}-${extra.amount ?? ""}`, {
      date: `${cycle}-01`,
      description: `Loja sintética ${number}/3`,
      cycle,
      installments: 3,
      installmentNumber: number,
      ...extra,
    });
  it("groups the installments of one purchase on its own, and later ones join", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const groups = async () =>
      (await cards.getCharges(session, card.id))
        .sort((a, b) => a.firstCycle.localeCompare(b.firstCycle))
        .map(({ planGroupId, planLink }) => [planGroupId, planLink]);
    await send(cards, session, card.id, part(1, "2026-09"));
    expect(await groups()).toEqual([[null, undefined]]);
    const lines = [part(1, "2026-09"), part(2, "2026-10")];
    await send(cards, session, card.id, ...lines);
    const [first] = await groups();
    expect(first).toEqual([expect.any(String), "inferred"]);
    expect(await groups()).toEqual([first, first]);
    await send(cards, session, card.id, ...lines, part(3, "2026-11"));
    expect(await groups()).toEqual([first, first, first]);
  });
  it("leaves in doubt what does not lead back to one purchase", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    // Two equal purchases, a month apart: installments 1 and 2 of different ones.
    await send(
      cards,
      session,
      card.id,
      part(1, "2026-10"),
      part(2, "2026-10"),
      part(1, "2026-09", { amount: "42.12" }),
      part(2, "2026-10", { amount: "99.00" }),
    );
    expect(
      (await cards.getCharges(session, card.id)).every(
        ({ planGroupId }) => !planGroupId,
      ),
    ).toBe(true);
  });
  it("never groups again what the person undid, unless they ask", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const lines = [part(1, "2026-09"), part(2, "2026-10")];
    await send(cards, session, card.id, ...lines);
    const [charge] = await cards.getCharges(session, card.id);
    await cards.unlinkInstallments(session, card.id, charge!.planGroupId!);
    lines.push(part(3, "2026-11"));
    await send(cards, session, card.id, ...lines);
    const after = await cards.getCharges(session, card.id);
    expect(after.map(({ planGroupId }) => planGroupId)).toEqual([
      null,
      null,
      null,
    ]);
    const { installmentCandidates } = await cards.invoices(session, card.id);
    expect(installmentCandidates).toMatchObject([
      { numbers: [1, 2, 3], refused: true },
    ]);
    await cards.linkInstallments(session, card.id, {
      chargeIds: installmentCandidates[0]!.chargeIds,
    });
    await send(cards, session, card.id, ...lines);
    const linked = await cards.getCharges(session, card.id);
    expect(new Set(linked.map(({ planGroupId }) => planGroupId)).size).toBe(1);
    expect(linked.every(({ planLink }) => planLink === undefined)).toBe(true);
  });
  it("withdraws an open installment the bank cancelled, even in an inferred group", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const first = part(1, "2026-09");
    await send(
      cards,
      session,
      card.id,
      first,
      part(2, "2026-10", { provisional: true }),
    );
    await send(cards, session, card.id, first);
    expect(await cards.getCharges(session, card.id)).toMatchObject([
      { installmentNumber: 1, planGroupId: null },
    ]);
  });
  it("follows an open charge until its invoice closes: new id, new cycle, or withdrawn", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const open = { provisional: true };
    await send(
      cards,
      session,
      card.id,
      connected("renamed", { ...open }),
      connected("moved", { ...open, description: "Muda de fatura" }),
      connected("canceled", { ...open, description: "Cancelada" }),
      connected("posted", { description: "Antiga" }),
    );
    expect(
      await send(
        cards,
        session,
        card.id,
        connected("final-id"),
        connected("moved", { description: "Muda de fatura", cycle: "2026-12" }),
      ),
    ).toEqual(["updated", "updated"]);
    const charges = await cards.getCharges(session, card.id);
    expect(charges.map((c) => [c.externalId, c.firstCycle]).sort()).toEqual([
      ["final-id", "2026-11"],
      ["moved", "2026-12"],
      // A closed charge outside the answer is history, not a cancellation.
      ["posted", "2026-11"],
    ]);
    // An empty answer withdraws nothing.
    await send(cards, session, card.id);
    expect(await cards.getCharges(session, card.id)).toHaveLength(3);
  });
  it("settles the invoice with a payment only the statement shows, and drops it when an account shows it", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const lines = [
      connected("purchase", { cycle: "2026-10", date: "2026-10-01" }),
      connected("payment", {
        cycle: "2026-10",
        description: "Pagamento",
        credit: true,
        settlement: true,
      }),
    ];
    await cards.importConnectedStatement(session, card.id, { lines });
    const invoice = async () =>
      (await cards.invoices(session, card.id)).invoices.find(
        (item) => item.cycle === "2026-10",
      );
    expect(await invoice()).toMatchObject({
      status: "paid",
      total: "42.10",
      paid: "42.10",
      outstanding: "0.00",
      items: [{ description: "Compra sintética conectada" }],
      payments: [{ entryId: null, amount: "42.10" }],
    });
    await cards.importConnectedStatement(session, card.id, {
      lines: [lines[0]!],
      settled: ["payment"],
    });
    expect(await invoice()).toMatchObject({ paid: "0.00", payments: [] });
  });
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
    expect(await send(cards, session, card.id, line)).toEqual(["created"]);
    expect(await send(cards, session, card.id, line)).toEqual(["duplicates"]);
    const existing = (await cards.getCharges(session, card.id))[0]!;
    await cards.removeCharge(session, card.id, existing.id, {
      version: existing.version,
    });
    expect(await send(cards, session, card.id, line)).toEqual(["review"]);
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
    await send(cards, session, card.id, line);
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
    expect(await send(cards, session, card.id, line)).toEqual(["review"]);
    expect((await cards.getCharges(session, card.id))[0]).toMatchObject({
      amount: "43.00",
      description: "Minha descrição",
    });
  });
});

describe("invoice a payment settles", () => {
  const card = { closingDay: 1, dueDay: 8 };
  const bills = [
    { cycle: "2026-05", closing: "2026-05-01", total: "1441.7487" },
    // The bank already took the early payment from this total.
    { cycle: "2026-06", closing: "2026-06-01", total: "0.0044" },
    { cycle: "2026-07", closing: "2026-07-01", total: "992.3644" },
  ];
  it.each([
    ["the invoice of the same value", "2026-05-06", "1441.75", "2026-05"],
    ["the open one when nothing is owed", "2026-07-20", "50.00", "2026-08"],
    ["part of the latest closed one", "2026-07-07", "100.00", "2026-07"],
    ["one before the first known", "2026-04-20", "936.42", "2026-04"],
  ])("is %s", (_name, date, amount, cycle) => {
    const paid = [
      { date: "2026-05-06", amount: "1441.75" },
      { date: "2026-07-07", amount: "992.36" },
    ].filter((p) => p.date < date);
    expect(
      settledCycles(card, bills, [...paid, { date, amount }]).payments.at(-1),
    ).toEqual({ date, amount, cycle });
  });
  it("sends a second payment before closing to the invoice being built", () => {
    expect(
      settledCycles(card, bills, [
        { date: "2026-05-31", amount: "1657.49" },
        { date: "2026-05-06", amount: "1441.75" },
      ]).payments.map((p) => p.cycle),
    ).toEqual(["2026-05", "2026-06"]);
  });
  it("falls back to the card's own days without invoices", () => {
    expect(
      settledCycles(
        card,
        [],
        [
          { date: "2026-05-06", amount: "10.00" },
          { date: "2026-05-20", amount: "10.00" },
        ],
      ).payments.map((p) => p.cycle),
    ).toEqual(["2026-05", "2026-06"]);
  });
  it("reads the due month in the card's own cycle", () => {
    expect(cycleDueIn(card, "2026-12")).toBe("2026-12");
    expect(cycleDueIn({ closingDay: 25, dueDay: 5 }, "2027-01")).toBe(
      "2026-12",
    );
  });
});

describe("invoices the bank shows as paid", () => {
  it("owe nothing, with a cent of difference or a balance carried to the next one", async () => {
    const { cards, session } = await setup();
    const card = await cards.create(session, cardInput);
    const line = (externalId: string, date: string, cycle: string) => ({
      externalId,
      date,
      cycle,
      description: externalId,
      amount: "10.00",
      credit: false,
      installments: 1,
      installmentNumber: null,
    });
    const lines = [
      line("carried", "2026-08-05", "2026-08"),
      line("paid", "2026-09-05", "2026-09"),
      line("owed", "2026-10-05", "2026-10"),
      {
        ...line("payment", "2026-09-15", "2026-09"),
        amount: "9.99",
        credit: true,
        settlement: true,
      },
    ];
    await cards.importConnectedStatement(session, card.id, {
      lines,
      settledUntil: "2026-09",
    });
    const [overview] = await cards.overview(session);
    expect(overview!.pending.map((i) => [i.cycle, i.outstanding])).toEqual([
      ["2026-10", "10.00"],
    ]);
    const { invoices } = await cards.invoices(session, card.id);
    expect(cardDebtAt([{ invoices }], "2026-10-20")).toBe("10.00");
  });
  it("are known only when payments cover the bank's total", () => {
    const card = { closingDay: 1, dueDay: 8 };
    const bills = [
      { cycle: "2026-05", closing: "2026-05-01", total: "17.50" },
      { cycle: "2026-06", closing: "2026-06-01", total: "37.93" },
      { cycle: "2026-07", closing: "2026-07-01", total: "20.00" },
    ];
    const until = (...payments: { date: string; amount: string }[]) =>
      settledCycles(card, bills, payments).until;
    expect(until()).toBeNull();
    expect(until({ date: "2026-06-08", amount: "37.93" })).toBe("2026-06");
    expect(until({ date: "2026-06-08", amount: "30.00" })).toBeNull();
  });
});
