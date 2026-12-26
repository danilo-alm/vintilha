import { describe, expect, it } from "vitest";
import {
  archiveAccount,
  editAccount,
  newAccount,
  orderAccounts,
  placeAccount,
} from "@/modules/accounts/commands/accounts";
import { accountsPage } from "@/modules/accounts/read-models/accounts-page";
import type {
  AccountDetails,
  AccountType,
} from "@/modules/accounts/domain/account";
import { setBalanceReference } from "@/modules/balances/commands/set-reference";
import {
  compareStatement,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import {
  balanceSummaries,
  balancesOn,
} from "@/modules/balances/read-models/balances";

const details: AccountDetails = {
  nickname: "Conta sintética",
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
};
const a = "00000000-0000-4000-8000-00000000000a";
const b = "00000000-0000-4000-8000-00000000000b";
const c = "00000000-0000-4000-8000-00000000000c";

describe("account commands", () => {
  it("creates an active account with the details given", () => {
    expect(newAccount(details)).toEqual({ ...details, archived: false });
  });

  it("edits details but never the currency of existing movements", () => {
    const current = { ...newAccount(details), sortOrder: 3 };
    expect(
      editAccount(current, {
        ...details,
        nickname: "Renomeada",
        favorite: true,
      }),
    ).toEqual({ ...current, nickname: "Renomeada", favorite: true });
    expect(() =>
      editAccount(current, { ...details, currency: "USD" }),
    ).toThrowError(expect.objectContaining({ code: "invalid" }));
  });

  it("archives and places, writing the optional fields explicitly", () => {
    const current = newAccount(details);
    expect(archiveAccount(current, true)).toEqual({
      ...current,
      sortOrder: 0,
      archived: true,
    });
    expect(placeAccount(current, 2)).toEqual({ ...current, sortOrder: 2 });
  });

  it("orders by position and refuses unknown or stale accounts as a whole", () => {
    const current = [
      { id: a, version: 1 },
      { id: b, version: 4 },
    ];
    expect(
      orderAccounts(current, [
        { id: b, version: 4 },
        { id: a, version: 1 },
      ]),
    ).toEqual([
      { id: b, version: 4, sortOrder: 1 },
      { id: a, version: 1, sortOrder: 2 },
    ]);
    expect(() => orderAccounts(current, [{ id: c, version: 1 }])).toThrowError(
      expect.objectContaining({ code: "notFound" }),
    );
    expect(() =>
      orderAccounts(current, [
        { id: a, version: 1 },
        { id: b, version: 3 },
      ]),
    ).toThrowError(
      expect.objectContaining({
        code: "conflict",
        subject: { collection: "accounts.accounts", id: b },
      }),
    );
  });
});

describe("balance reference command", () => {
  const context = { now: "2026-11-12T10:00:00.000Z" };
  it("creates the first reference and keeps earlier ones in the history", () => {
    const draft: BalancesState = { references: [] };
    setBalanceReference(
      draft,
      {
        accountId: a,
        version: null,
        date: "2026-11-01",
        amount: "100.10",
        note: "",
      },
      context,
    );
    expect(draft.references).toEqual([
      {
        id: a,
        version: 0,
        date: "2026-11-01",
        amount: "100.10",
        note: "",
        recordedAt: context.now,
        history: [],
      },
    ]);
    draft.references[0]!.version = 1;
    setBalanceReference(
      draft,
      {
        accountId: a,
        version: 1,
        date: "2026-11-05",
        amount: "-0.01",
        note: "Revisado",
      },
      { now: "2026-11-13T09:00:00.000Z" },
    );
    expect(draft.references[0]).toMatchObject({
      date: "2026-11-05",
      amount: "-0.01",
      note: "Revisado",
      recordedAt: "2026-11-13T09:00:00.000Z",
      history: [
        {
          version: 1,
          recordedAt: context.now,
          date: "2026-11-01",
          amount: "100.10",
          note: "",
        },
      ],
    });
  });

  it.each([
    ["a stale version", 1, 2],
    ["a version where there is none", null, 1],
    ["no version where there is one", 2, null],
  ])("refuses %s, naming the reference", (_, stored, sent) => {
    const draft: BalancesState = {
      references:
        stored === null
          ? []
          : [
              {
                id: a,
                version: stored,
                date: "2026-11-01",
                amount: "1.00",
                note: "",
                recordedAt: context.now,
                history: [],
              },
            ],
    };
    const before = structuredClone(draft);
    expect(() =>
      setBalanceReference(
        draft,
        {
          accountId: a,
          version: sent,
          date: "2026-11-02",
          amount: "2.00",
          note: "",
        },
        context,
      ),
    ).toThrowError(
      expect.objectContaining({
        code: "conflict",
        subject: { collection: "balances.references", id: a },
      }),
    );
    expect(draft).toEqual(before);
  });
});

describe("balance read models", () => {
  const reference = (accountId: string, amount: string) => ({
    accountId,
    version: 1,
    date: "2026-11-01",
    amount,
    note: "",
    recordedAt: "2026-11-01T12:00:00.000Z",
    history: [],
  });
  const entry = (
    accountId: string,
    kind: "expense" | "income",
    amount: string,
    date: string,
    status: "posted" | "pending" = "posted",
  ) => ({
    kind,
    amount,
    currency: "BRL" as const,
    accountId,
    destinationAccountId: null,
    date,
    destinationDate: null,
    direction: null,
    destinationAmount: null,
    destinationCurrency: null,
    status,
  });
  const sources = {
    accounts: [
      { id: a, currency: "BRL" as const },
      { id: b, currency: "BRL" as const },
    ],
    references: [reference(a, "1000.00")],
    entries: [
      entry(a, "expense", "0.10", "2026-10-31"),
      entry(a, "expense", "0.20", "2026-11-01"),
      entry(a, "income", "33.33", "2026-11-02"),
      entry(a, "expense", "5.00", "2026-11-03", "pending"),
    ],
    rates: [],
  };

  it("counts movements from the reference date and leaves accounts without one as null", () => {
    const [first, second] = balanceSummaries(sources, [], "2026-11-12");
    expect(first).toMatchObject({
      balance: "1033.13",
      presentation: "1033.13",
      movementsCounted: 2,
      movementsBeforeReference: 1,
      pendingCount: 1,
      pendingAmount: "-5.00",
    });
    expect(first).not.toHaveProperty("statement");
    expect(second).toMatchObject({ balance: null, presentation: null });
  });

  it("leaves what is dated after today out of the balance, and counts it apart", () => {
    const ahead = {
      ...sources,
      entries: [
        ...sources.entries,
        entry(a, "income", "2350.00", "2026-11-13"),
        entry(b, "income", "1.00", "2026-11-13"),
      ],
    };
    const [first, second] = balanceSummaries(ahead, [], "2026-11-12");
    expect(first).toMatchObject({
      balance: "1033.13",
      movementsCounted: 2,
      movementsBeforeReference: 1,
      aheadCount: 1,
      aheadAmount: "2350.00",
    });
    expect(second).toMatchObject({
      movementsBeforeReference: 0,
      aheadCount: 1,
    });
    // On its day it counts.
    expect(balanceSummaries(ahead, [], "2026-11-13")[0]!.balance).toBe(
      "3383.13",
    );
  });

  it("works out the earlier opening balance that counts what came before, keeping today's", () => {
    const older = {
      ...sources,
      entries: [...sources.entries, entry(a, "income", "50.00", "2026-10-05")],
    };
    const [first, second] = balanceSummaries(older, [], "2026-11-12");
    expect(first!.earlierOpening).toEqual({
      date: "2026-10-05",
      amount: "950.10",
    });
    expect(second).not.toHaveProperty("earlierOpening");
    const [moved] = balanceSummaries(
      {
        ...older,
        references: [{ ...reference(a, "950.10"), date: "2026-10-05" }],
      },
      [],
      "2026-11-12",
    );
    expect(moved).toMatchObject({
      balance: first!.balance,
      movementsBeforeReference: 0,
    });
    expect(moved).not.toHaveProperty("earlierOpening");
  });

  it("compares the statement with the balance on its own date", () => {
    const [first, second] = balanceSummaries(
      sources,
      [
        { accountId: a, amount: "999.80", date: "2026-11-01" },
        { accountId: b, amount: "10.00", date: "2026-11-01" },
      ],
      "2026-11-12",
    );
    expect(first!.statement).toEqual({
      amount: "999.80",
      date: "2026-11-01",
      calculated: "999.80",
      difference: "0.00",
      result: "matches",
    });
    expect(second!.statement).toEqual({
      amount: "10.00",
      date: "2026-11-01",
      calculated: null,
      difference: null,
      result: null,
    });
  });

  it("tells whether the bank figure is above or below the calculated one", () => {
    expect(
      compareStatement({ amount: "10.01", date: "2026-11-01" }, "10.00"),
    ).toMatchObject({ difference: "0.01", result: "above" });
    expect(
      compareStatement({ amount: "9.99", date: "2026-11-01" }, "10.00"),
    ).toMatchObject({ difference: "-0.01", result: "below" });
  });

  it("calculates past dates without later movements", () => {
    const series = balancesOn(sources, [
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ]);
    expect(series.get("2026-10-31")![0]!.balance).toBeNull();
    expect(series.get("2026-11-01")![0]!.balance).toBe("999.80");
    expect(series.get("2026-11-02")![0]!.balance).toBe("1033.13");
  });
});

describe("accounts collection read model", () => {
  const account = (
    id: string,
    extra: Partial<{
      type: AccountType;
      archived: boolean;
      favorite: boolean;
      sortOrder: number;
    }>,
  ) => ({
    id,
    type: "checking" as AccountType,
    archived: false,
    favorite: false,
    sortOrder: 0,
    ...extra,
  });
  const balance = (
    accountId: string,
    balance: string | null,
    presentation: string | null,
    currency: "BRL" | "USD" = "BRL",
  ) => ({ accountId, balance, presentation, currency });

  it("totals known balances exactly and flags the missing ones", () => {
    const page = accountsPage(
      [
        account(a, { favorite: true }),
        account(b, {}),
        account(c, { archived: true }),
      ],
      [
        balance(a, "0.10", "0.10"),
        balance(b, "0.20", "0.20"),
        balance(c, "999.00", "999.00"),
      ],
      { archived: false },
    );
    expect(page.list.map((item) => item.id)).toEqual([a, b]);
    expect(page.total).toBe("0.30");
    expect(page.missing).toBe(0);
    expect(page.hasConverted).toBe(false);
  });

  it("groups the accounts by what they are for, each with its exact total", () => {
    const { groups } = accountsPage(
      [
        account(a, {}),
        account(b, { type: "savings" }),
        account(c, { type: "cash" }),
      ],
      [
        balance(a, "100.10", "100.10"),
        balance(b, "20.20", "20.20"),
        balance(c, "0.20", "0.20"),
      ],
      { archived: false, kept: [{ accountId: b, reserved: "15.05" }] },
    );
    expect(
      groups.map(({ key, accounts, amount, kept }) => ({
        key,
        ids: accounts.map(({ id }) => id),
        amount,
        kept,
      })),
    ).toEqual([
      { key: "daily", ids: [a, c], amount: "100.30", kept: null },
      { key: "saved", ids: [b], amount: "20.20", kept: "15.05" },
    ]);
  });

  it("has no total for a group whose balances are not known, never zero", () => {
    const { groups } = accountsPage(
      [account(a, {}), account(b, { type: "investment" })],
      [balance(a, "10.00", "10.00"), balance(b, null, null)],
      { archived: false },
    );
    expect(groups.map(({ key, amount }) => [key, amount])).toEqual([
      ["daily", "10.00"],
      ["broker", null],
    ]);
  });

  it("tells which accounts do not match their last statement, and by how much", () => {
    const statement = (
      result: "above" | "below" | "matches",
      difference: string,
    ) =>
      ({
        date: "2026-11-09",
        amount: "90.00",
        calculated: "100.00",
        difference,
        result,
      }) as never;
    const { unmatched } = accountsPage(
      [account(a, {}), account(b, {}), account(c, {})],
      [
        {
          ...balance(a, "100.00", "100.00"),
          statement: statement("below", "-10.00"),
        },
        {
          ...balance(b, "90.00", "90.00"),
          statement: statement("matches", "0.00"),
        },
        balance(c, "5.00", "5.00"),
      ],
      { archived: false },
    );
    expect(unmatched).toMatchObject([
      {
        account: { id: a },
        bank: "90.00",
        difference: "10.00",
        result: "below",
      },
    ]);
  });

  it("leaves foreign accounts without a rate out of the total, never as zero", () => {
    const page = accountsPage(
      [account(a, {}), account(b, {}), account(c, {})],
      [
        balance(a, "10.00", null, "USD"),
        balance(b, null, null),
        balance(c, "5.00", "27.50", "USD"),
      ],
      { archived: false },
    );
    expect(page.total).toBe("27.50");
    expect(page.missing).toBe(1);
    expect(page.withoutRate).toBe(1);
    expect(page.missingCurrencies).toEqual(["USD"]);
    expect(page.hasConverted).toBe(true);
  });

  it("has no total when no balance is known", () => {
    expect(
      accountsPage([account(a, {})], [balance(a, null, null)], {
        archived: false,
      }).total,
    ).toBeNull();
  });

  it("keeps the manual order, with unplaced accounts last", () => {
    const page = accountsPage(
      [
        account(a, { sortOrder: 0 }),
        account(b, { sortOrder: 2 }),
        account(c, { sortOrder: 1 }),
      ],
      [],
      { archived: false },
    );
    expect(page.list.map((item) => item.id)).toEqual([b, c, a]);
  });

  it("sizes the parts of the total, and gives a debt its value but no share", () => {
    const page = accountsPage(
      [
        account(a, {}),
        account(b, { type: "investment" }),
        account(c, { type: "liability" }),
      ],
      [
        balance(a, "75.00", "75.00"),
        balance(b, "25.00", "25.00"),
        balance(c, "-40.00", "-40.00"),
      ],
      { archived: false },
    );
    expect(page.groups).toMatchObject([
      { key: "daily", amount: "75.00", share: 75 },
      { key: "broker", amount: "25.00", share: 25 },
      { key: "debt", amount: "-40.00", share: 0 },
    ]);
  });
});
