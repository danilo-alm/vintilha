import { describe, expect, it } from "vitest";
import {
  chargeAnswers,
  cycleChoices,
  describedAs,
  entryAnswers,
  installmentGroups,
  movementDetails,
  movementProblems,
  movementView,
  newMovement,
  placedAt,
  purchaseSteps,
  quickCategories,
  quickPlaces,
  usualPlaces,
  type MovementAnswers,
  type MovementContext,
} from "@/modules/transactions/read-models/movement-answers";
import type { EntryDetails, Rule } from "@/modules/transactions/domain/ledger";

const [wallet, bank, dollar, old, card, food, home, purchase] = Array.from(
  { length: 8 },
  (_, index) => `${index + 1}`.repeat(8) + "-1111-4111-8111-111111111111",
) as [string, string, string, string, string, string, string, string];

const context = (over: Partial<MovementContext> = {}): MovementContext => ({
  accounts: [
    { id: old, nickname: "Antiga", currency: "BRL", archived: true },
    { id: wallet, nickname: "Carteira", currency: "BRL" },
    { id: bank, nickname: "Banco", currency: "BRL" },
    { id: dollar, nickname: "Dólar", currency: "USD" },
  ],
  cards: [{ id: card, nickname: "Cartão", closingDay: 10 }],
  categoryIds: [food, home],
  ...over,
});
const answers = (over: Partial<MovementAnswers> = {}) =>
  newMovement("2026-11-10", {
    amount: "10.00",
    description: "Pão",
    ...over,
  });
const bakery = {
  name: "Padaria do Zé",
  payee: true,
  categories: { income: home, expense: food },
};

describe("where the money left or reached", () => {
  it("starts on the usual place of each kind, and on an open account without one", () => {
    const usual = {
      expense: card,
      income: bank,
      transfer: { from: bank, to: dollar },
    };
    const view = (kind: MovementAnswers["kind"], over = {}) =>
      movementView(answers({ kind }), context({ usual, ...over }));
    expect(view("expense").card?.id).toBe(card);
    expect(view("income")).toMatchObject({ placeId: bank, card: null });
    expect(view("transfer")).toMatchObject({
      placeId: bank,
      destination: { id: dollar },
      crossCurrency: true,
    });
    expect(view("adjustment").placeId).toBe(wallet);
    expect(view("expense", { usual: null }).placeId).toBe(wallet);
    // A usual place that was archived is not offered again.
    expect(view("expense", { usual: { ...usual, expense: old } }).placeId).toBe(
      wallet,
    );
    expect(view("expense", { accounts: [], usual: null }).card?.id).toBe(card);
    expect(
      view("expense", { accounts: [], cards: [], usual: null }).placeId,
    ).toBe("");
  });
  it("leaves a card behind when the money is not spent", () => {
    const view = movementView(
      answers({ kind: "income", placeId: card }),
      context(),
    );
    expect(view).toMatchObject({ card: null, placeId: wallet });
  });
  it("keeps to the place the form belongs to", () => {
    expect(
      movementView(
        answers({ placeId: wallet }),
        context({ fixedPlaceId: bank }),
      ).placeId,
    ).toBe(bank);
  });
  it("answers the other end alone when there is only one other account", () => {
    const two = context({ accounts: context().accounts.slice(0, 3) });
    expect(
      movementView(answers({ kind: "transfer" }), two).destination?.id,
    ).toBe(bank);
    expect(
      movementView(answers({ kind: "transfer" }), context()).destination,
    ).toBeNull();
  });
  it("swaps the two ends instead of pointing both to one account", () => {
    const start = answers({
      kind: "transfer",
      placeId: wallet,
      destinationId: bank,
    });
    expect(placedAt(start, context(), "placeId", bank)).toMatchObject({
      placeId: bank,
      destinationId: wallet,
    });
    expect(placedAt(start, context(), "destinationId", wallet)).toMatchObject({
      placeId: bank,
      destinationId: wallet,
    });
    expect(placedAt(start, context(), "destinationId", dollar)).toMatchObject({
      placeId: wallet,
      destinationId: dollar,
    });
  });
  it("moves the starting account away when it is chosen as the destination", () => {
    const usual = {
      expense: null,
      income: null,
      transfer: { from: wallet, to: bank },
    };
    for (const known of [context(), context({ usual })]) {
      const moved = placedAt(
        { ...answers({ kind: "transfer" }), placeId: "" },
        known,
        "destinationId",
        wallet,
      );
      const { placeId, destination } = movementView(moved, known);
      expect(placeId).toBe(bank);
      expect(destination?.id).toBe(wallet);
    }
  });
  it("forgets the statement of the card left behind", () => {
    expect(
      placedAt(
        answers({ placeId: card, cycle: "2026-09" }),
        context(),
        "placeId",
        bank,
      ).cycle,
    ).toBe("");
  });
});

describe("usual places", () => {
  const entry = (over: object) =>
    ({
      kind: "expense",
      date: "2026-11-01",
      accountId: bank,
      destinationAccountId: null,
      origin: { type: "manual", recordedAt: "2026-11-01T10:00:00Z" },
      ...over,
    }) as never;
  const charge = (over: object = {}) =>
    ({ kind: "purchase", date: "2026-11-05", cardId: card, ...over }) as never;
  it("takes the most frequent of the latest ones the person typed", () => {
    expect(
      usualPlaces({
        entries: [
          entry({ accountId: wallet, date: "2026-11-09" }),
          entry({}),
          entry({}),
          entry({ kind: "income", accountId: wallet }),
          entry({ kind: "transfer", destinationAccountId: wallet }),
          // Neither imports nor invoice payments say where the person spends.
          ...Array.from({ length: 5 }, () =>
            entry({ accountId: old, origin: { type: "import" } }),
          ),
          ...Array.from({ length: 5 }, () =>
            entry({ accountId: old, cardPayment: { cardId: card } }),
          ),
        ],
        charges: [
          charge(),
          charge({ kind: "fee" }),
          charge({ externalId: "x" }),
        ],
      }),
    ).toEqual({
      expense: bank,
      income: wallet,
      transfer: { from: bank, to: wallet },
    });
  });
  it("prefers the latest between equals, lets old habits go and knows nothing at first", () => {
    const places = (entries: never[], charges: never[] = []) =>
      usualPlaces({ entries, charges }).expense;
    expect(places([entry({})], [charge()])).toBe(card);
    expect(
      places([
        entry({
          accountId: wallet,
          origin: { type: "manual", recordedAt: "2026-11-01T11:00:00Z" },
        }),
        entry({}),
      ]),
    ).toBe(wallet);
    expect(
      places(
        Array.from({ length: 30 }, () => entry({ date: "2025-01-01" })),
        Array.from({ length: 10 }, () => charge()),
      ),
    ).toBe(card);
    expect(usualPlaces({ entries: [], charges: [] })).toEqual({
      expense: null,
      income: null,
      transfer: null,
    });
  });
});

describe("who and which category", () => {
  const known = context({ suggestions: [bakery] });
  it("takes both from the name chosen while describing", () => {
    const chosen = describedAs(answers({ description: "pad" }), bakery);
    expect(movementView(chosen, known)).toMatchObject({
      description: "Padaria do Zé",
      payee: "Padaria do Zé",
      categoryId: food,
      categoryFrom: "payee",
    });
    expect(movementView({ ...chosen, kind: "income" }, known).categoryId).toBe(
      home,
    );
    // Detailing keeps who it was; naming something else does not.
    expect(
      movementView({ ...chosen, description: "Padaria do Zé, bolo" }, known),
    ).toMatchObject({ payee: "Padaria do Zé", categoryId: food });
    expect(
      movementView({ ...chosen, description: "Mercado" }, known),
    ).toMatchObject({ payee: "", categoryId: "", categoryFrom: null });
  });
  it("recognizes a known name typed to the end", () => {
    expect(
      movementView(answers({ description: "padaria do ze" }), known),
    ).toMatchObject({ payee: "Padaria do Zé", categoryId: food });
  });
  it("does not make a payee out of a plain description", () => {
    const text = { ...bakery, name: "Pão", payee: false };
    const described = context({ suggestions: [text] });
    expect(movementView(describedAs(answers(), text), described)).toMatchObject(
      { payee: "", categoryId: food },
    );
  });
  it("never replaces what the person said", () => {
    const own = describedAs(answers({ categoryId: home }), bakery);
    expect(movementView(own, known)).toMatchObject({
      categoryId: home,
      categoryFrom: null,
    });
    expect(
      movementView({ ...own, payee: "Outro", categoryId: "" }, known),
    ).toMatchObject({ payee: "Outro", categoryId: "" });
  });
  it("follows a rule before the last time, only on accounts and on existing categories", () => {
    const rule = {
      name: "Pão",
      matchField: "any",
      matchType: "contains",
      matchValue: "padaria",
      accountId: null,
      setCategoryId: home,
      addTagIds: [],
      renameTo: null,
      active: true,
      priority: 1,
    } as unknown as Rule;
    const chosen = describedAs(answers(), bakery);
    const ruled = { ...known, rules: [rule] };
    expect(movementView(chosen, ruled)).toMatchObject({
      categoryId: home,
      categoryFrom: "rule",
    });
    expect(movementView({ ...chosen, placeId: card }, ruled).categoryId).toBe(
      food,
    );
    expect(movementView(chosen, { ...ruled, categoryIds: [] }).categoryId).toBe(
      "",
    );
  });
});

describe("what is sent", () => {
  it("is a movement for an account", () => {
    expect(movementDetails(answers({ amount: "10,5" }), context())).toEqual({
      target: "entry",
      details: {
        kind: "expense",
        amount: "10.5",
        currency: "BRL",
        accountId: wallet,
        destinationAccountId: null,
        date: "2026-11-10",
        destinationDate: null,
        description: "Pão",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
        direction: null,
        destinationAmount: null,
        destinationCurrency: null,
        splits: null,
      },
    });
  });
  it("is a charge for a card, on the statement of its date", () => {
    const bought = answers({
      placeId: card,
      installments: 3,
      date: "2026-11-11",
      // Nothing of an account goes to a card.
      notes: "nota",
      status: "pending",
    });
    expect(movementDetails(bought, context())).toEqual({
      target: "charge",
      cardId: card,
      details: {
        kind: "purchase",
        date: "2026-11-11",
        description: "Pão",
        merchant: "",
        amount: "10.00",
        installments: 3,
        installmentNumber: null,
        firstCycle: "2026-12",
        categoryId: null,
        refundOf: null,
      },
    });
    expect(movementProblems(bought, context())).toEqual([]);
    const interest = movementDetails(
      { ...bought, chargeKind: "interest", cycle: "2027-01" },
      context(),
    );
    expect(interest.details).toMatchObject({
      installments: 1,
      firstCycle: "2027-01",
    });
  });
  it("names a transfer after its destination and lets it arrive the same day", () => {
    const moved = answers({
      kind: "transfer",
      description: " ",
      destinationId: bank,
    });
    const named = context({ nameTransfer: (to) => `Para ${to}` });
    expect(movementDetails(moved, named).details).toMatchObject({
      description: "Para Banco",
      destinationDate: "2026-11-10",
      categoryId: null,
    });
    expect(movementProblems(moved, named)).toEqual([]);
    expect(movementProblems(moved, context())).toContain("description");
  });
  it("gives back what was recorded when nothing changes", () => {
    const entry = {
      kind: "transfer",
      amount: "50.00",
      currency: "BRL",
      accountId: bank,
      destinationAccountId: dollar,
      date: "2026-10-01",
      destinationDate: "2026-10-03",
      description: "Envio",
      payee: "",
      notes: "nota",
      categoryId: null,
      tagIds: [food],
      status: "pending",
      direction: null,
      destinationAmount: "9.00",
      destinationCurrency: "USD",
      splits: null,
    } as unknown as EntryDetails;
    expect(movementDetails(entryAnswers(entry), context()).details).toEqual(
      entry,
    );
    const split = {
      ...entry,
      kind: "expense",
      destinationAccountId: null,
      destinationDate: null,
      destinationAmount: null,
      destinationCurrency: null,
      splits: [
        { id: food, categoryId: food, amount: "20.00", note: "" },
        { id: home, categoryId: null, amount: "30.00", note: "Ana" },
      ],
    } as unknown as EntryDetails;
    expect(movementDetails(entryAnswers(split), context()).details).toEqual(
      split,
    );
    const charge = {
      id: "charge",
      version: 1,
      cardId: card,
      kind: "purchase",
      date: "2026-10-01",
      description: "Compra",
      merchant: "Loja",
      amount: "30.00",
      installments: 3,
      installmentNumber: 2,
      firstCycle: "2026-08",
      categoryId: food,
      refundOf: null,
    } as const;
    const sent = movementDetails(chargeAnswers(charge), context()).details;
    expect({ ...sent, id: "charge", version: 1, cardId: card }).toEqual(charge);
  });
  it("suggests nothing over a record without category or payee", () => {
    const entry = {
      ...(movementDetails(answers({ description: "Padaria do Zé" }), context())
        .details as unknown as EntryDetails),
    };
    expect(
      movementView(entryAnswers(entry), context({ suggestions: [bakery] })),
    ).toMatchObject({ payee: "", categoryId: "" });
  });
});

describe("what is missing", () => {
  it("names every answer to fix", () => {
    expect(
      movementProblems(newMovement("2026-11-10"), context()).sort(),
    ).toEqual(["amount", "description"]);
    expect(
      movementProblems(
        newMovement("2026-11-10", { placeId: card }),
        context(),
      ).sort(),
    ).toEqual(["amount", "description"]);
    expect(movementProblems(answers({ date: "" }), context())).toEqual([
      "date",
    ]);
    expect(
      movementProblems(answers({ date: "", placeId: card }), context()).sort(),
    ).toEqual(["cycle", "date"]);
    expect(
      movementProblems(answers(), context({ accounts: [], cards: [] })),
    ).toContain("placeId");
  });
  it("asks for the other account of a transfer along with everything else", () => {
    const moved = newMovement("2026-11-10", { kind: "transfer" });
    expect(movementProblems(moved, context())).toEqual(
      expect.arrayContaining(["amount", "description", "destinationId"]),
    );
    expect(
      movementProblems(
        answers({ kind: "transfer", placeId: bank, destinationId: bank }),
        context(),
      ),
    ).toEqual(["destinationId"]);
    expect(
      movementProblems(
        answers({ kind: "transfer", destinationId: dollar }),
        context(),
      ),
    ).toEqual(["destinationAmount"]);
    expect(
      movementProblems(
        answers({
          kind: "transfer",
          destinationId: bank,
          destinationDate: "",
        }),
        context(),
      ),
    ).toEqual(["destinationDate"]);
  });
  it("only accepts parts that close the total", () => {
    const parts = (last: string) => [
      { key: "a", categoryId: food, amount: "4,00", note: "" },
      { key: "b", categoryId: "", amount: last, note: "" },
    ];
    expect(
      movementProblems(answers({ parts: parts("5,00") }), context()),
    ).toEqual(["splits"]);
    expect(
      movementProblems(answers({ parts: parts("6,00") }), context()),
    ).toEqual([]);
    // A card has no parts.
    expect(
      movementProblems(
        answers({ parts: parts("5,00"), placeId: card }),
        context(),
      ),
    ).toEqual([]);
  });
  it("keeps a refund within its purchase and a purchase above its refunds", () => {
    const refund = answers({ placeId: card, chargeKind: "refund" });
    expect(movementProblems(refund, context())).toEqual(["refundOf"]);
    expect(movementProblems({ ...refund, amount: "" }, context())).toEqual(
      expect.arrayContaining(["amount", "refundOf"]),
    );
    const purchases = (available: string) =>
      context({ purchases: [{ id: purchase, available }] });
    expect(movementProblems(refund, purchases("10.00"))).toEqual([]);
    // Among several, the purchase is a question: a guess could credit the wrong one.
    expect(
      movementProblems(
        refund,
        context({
          purchases: [
            { id: purchase, available: "10.00" },
            { id: "another", available: "10.00" },
          ],
        }),
      ),
    ).toEqual(["refundOf"]);
    expect(movementProblems(refund, purchases("9.99"))).toEqual([
      "aboveRefundable",
    ]);
    expect(
      movementProblems(
        answers({ placeId: card }),
        context({ refunded: "10.01" }),
      ),
    ).toEqual(["belowRefunded"]);
  });
});

describe("installments and statements", () => {
  it("shows the exact installments, the extra cents first", () => {
    expect(installmentGroups("100,00", 3)).toEqual([
      { count: 1, amount: "33.34" },
      { count: 2, amount: "33.33" },
    ]);
    expect(installmentGroups("120.00", 12)).toEqual([
      { count: 12, amount: "10.00" },
    ]);
    expect(installmentGroups("", 3)).toEqual([]);
  });
  it("offers the statements around the suggested one and keeps an older choice", () => {
    const around = cycleChoices("2026-11", "");
    expect(around).toHaveLength(25);
    expect([around[0], around.at(-1)]).toEqual(["2025-11", "2027-11"]);
    expect(cycleChoices("2026-11", "2020-01")[0]).toBe("2020-01");
    expect(cycleChoices("", "2020-01")).toEqual(["2020-01"]);
    expect(cycleChoices("", "")).toEqual([]);
  });
});

describe("what one tap offers", () => {
  it("puts the usual place first, keeps a card among the few and leaves archived ones out", () => {
    const usual = {
      expense: wallet,
      income: bank,
      transfer: { from: dollar, to: bank },
    };
    expect(quickPlaces(context({ usual }), "expense")).toEqual([
      wallet,
      bank,
      card,
    ]);
    // Money comes into accounts, never into a card.
    expect(quickPlaces(context({ usual }), "income")).toEqual([
      bank,
      wallet,
      dollar,
    ]);
    expect(quickPlaces(context({ usual }), "transfer")[0]).toBe(dollar);
    expect(quickPlaces(context(), "expense", 2)).toEqual([wallet, card]);
  });
  it("puts the categories of the most used names first, each once", () => {
    expect(
      quickCategories(context({ suggestions: [bakery] }), "expense").length,
    ).toBeGreaterThan(1);
    // Money that comes in never starts from the categories of spending.
    expect(
      quickCategories(context({ suggestions: [bakery] }), "income"),
    ).toEqual([home]);
    expect(
      quickCategories(
        context({ suggestions: [bakery], incomeCategoryIds: [food] }),
        "income",
      ),
    ).toEqual([home, food]);
    // Nor a purchase from the salary.
    expect(
      quickCategories(context({ incomeCategoryIds: [food] }), "expense"),
    ).not.toContain(food);
    // A category that was removed is not offered.
    expect(
      quickCategories(
        context({ suggestions: [bakery], categoryIds: [food] }),
        "income",
      ),
    ).toEqual([]);
  });
});

describe("when a purchase leaves the account", () => {
  const cards = [{ id: card, nickname: "Cartão", closingDay: 10, dueDay: 20 }];
  it("goes from the closing of its statement to the due date of the last installment", () => {
    const steps = purchaseSteps(
      answers({ placeId: card, amount: "100.00", installments: 3 }),
      context({ cards }),
    )!;
    expect(steps.amount).toBe("100.00");
    expect(steps.first).toBe(steps.groups[0]!.amount);
    expect(steps.closing <= steps.due).toBe(true);
    const months = (date: string) =>
      Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));
    expect(months(steps.lastDue) - months(steps.due)).toBe(2);
  });
  it("says nothing without a due day or outside a card", () => {
    expect(purchaseSteps(answers({ placeId: card }), context())).toBeNull();
    expect(
      purchaseSteps(answers({ placeId: bank }), context({ cards })),
    ).toBeNull();
  });
});
