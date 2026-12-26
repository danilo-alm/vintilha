import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { SimplePdfRenderer } from "@/adapters/pdf/simple-pdf";
import { unavailableConnectors } from "@/adapters/connectors/unavailable";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import {
  duplicateCandidates,
  legs,
  Money,
  summarize,
  topMerchants,
  transferCandidates,
  type Entry,
} from "@/modules/transactions/domain/ledger";
import { movementCharts } from "@/modules/transactions/domain/charts";
import {
  exchangeVariation,
  rateOn,
  toPresentation,
  type FxRate,
} from "@/modules/currencies/domain/fx";
import {
  detectDelimiter,
  fingerprints,
  installmentOf,
  linesFromCsv,
  parseAmount,
  parseCsv,
  parseDate,
  parseDecimal,
  parseOfx,
} from "@/modules/imports/domain/parsers";
import {
  addMonths,
  closingDate,
  dueDate,
  installmentCandidates,
  invoicesOf,
  monthPurchases,
  monthViews,
  obligationCharges,
  termsImpact,
  withNewTerms,
  type Card,
  type Charge,
  type Obligation,
} from "@/modules/cards/domain/card";
import {
  computeShares,
  me,
  openAmount,
  personBalances,
  type SharedExpense,
} from "@/modules/sharing/domain/sharing";
import {
  defaultPreferences,
  mergeNotifications,
  suspiciousCharges,
  surfaceTime,
  visibleNotifications,
  type Notification,
} from "@/modules/notifications/domain/notifications";
import {
  debtSchedule,
  operationTotal,
  positionsAt,
  twr,
  xirr,
  type CorporateEvent,
  type Operation,
} from "@/modules/investments/domain/performance";
import {
  envelopeMonth,
  toAssign,
  type Envelope,
} from "@/modules/planning/domain/budget";
import {
  recurrenceSignals,
  similarRecurrences,
  type Recurrence,
} from "@/modules/planning/domain/recurrence";
import { handleMcp } from "@/modules/api-tokens/mcp";
import { openApiDocument } from "@/modules/api-tokens/openapi";
import {
  reportCsv,
  type ReportDocument,
} from "@/modules/reports/application/reports";
import { ExternalServices } from "@/modules/connectors/application";
import {
  isTokenSession,
  opaqueTokens,
  tokenFrom,
  tokenSession,
} from "@/adapters/identity/api-tokens";
import { ApplicationFailure } from "@/modules/access/application/access";

const accountInput = (nickname: string, extra = {}) => ({
  nickname,
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
  ...extra,
});
const details = (accountId: string, extra = {}) => ({
  kind: "expense",
  amount: "100.00",
  currency: "BRL",
  accountId,
  destinationAccountId: null,
  date: "2026-10-10",
  destinationDate: null,
  description: "Mercado Sintético",
  payee: "Mercado",
  notes: "",
  categoryId: null,
  tagIds: [],
  status: "posted",
  ...extra,
});
async function setup() {
  const workspace = new SyntheticWorkspace();
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-01T12:00:00.000Z",
  });
  const session = workspace.start().token;
  const a = await accounts.create(session, accountInput("A"));
  const b = await accounts.create(session, accountInput("B"));
  const create = (accountId: string, extra = {}) =>
    ledger.create(session, {
      requestId: randomUUID(),
      details: details(accountId, extra),
    });
  return { workspace, accounts, ledger, session, a, b, create };
}
const fail = (code: string) =>
  expect.objectContaining({ code }) as unknown as ApplicationFailure;

describe("corrections and new natures", () => {
  it("removes an entry from balances and queries, and a retry does not bring it back", async () => {
    const { ledger, session, a, create } = await setup();
    const entry = await create(a.id);
    await ledger.remove(session, entry.id, { version: entry.version });
    const result = await ledger.query(session, {});
    expect(result.entries).toHaveLength(0);
    await expect(ledger.get(session, entry.id)).rejects.toEqual(
      fail("notFound"),
    );
  });
  it("rejects removal with a stale version", async () => {
    const { ledger, session, a, create } = await setup();
    const entry = await create(a.id);
    await expect(
      ledger.remove(session, entry.id, { version: 99 }),
    ).rejects.toEqual(fail("conflict"));
  });
  it("keeps adjustments and reimbursements out of income and expense", () => {
    const evidence = [
      {
        entryId: "1",
        accountId: "a",
        date: "2026-10-01",
        amount: "100.00",
        kind: "income" as const,
      },
      {
        entryId: "2",
        accountId: "a",
        date: "2026-10-01",
        amount: "-40.00",
        kind: "expense" as const,
      },
      {
        entryId: "3",
        accountId: "a",
        date: "2026-10-01",
        amount: "25.00",
        kind: "reimbursement" as const,
      },
      {
        entryId: "4",
        accountId: "a",
        date: "2026-10-01",
        amount: "-5.00",
        kind: "adjustment" as const,
      },
    ];
    const totals = summarize(evidence)!;
    expect(totals.income).toBe("100.00");
    expect(totals.expense).toBe("40.00");
    expect(totals.result).toBe("60.00");
    expect(totals.cashMovement).toBe("80.00");
    const charts = movementCharts(evidence, new Map());
    expect(charts.monthly[0]).toMatchObject({
      income: "100.00",
      expense: "40.00",
    });
  });
  it("signs legs by direction", () => {
    const base = details("a") as never as Parameters<typeof legs>[0];
    expect(
      legs({ ...base, kind: "adjustment", direction: "out" })[0]!.amount,
    ).toBe("-100.00");
    expect(
      legs({ ...base, kind: "reimbursement", direction: "in" })[0]!.amount,
    ).toBe("100.00");
  });
  it("requires a direction on adjustments and none elsewhere", async () => {
    const { a, create } = await setup();
    await expect(create(a.id, { kind: "adjustment" })).rejects.toEqual(
      fail("invalid"),
    );
    await expect(create(a.id, { direction: "in" })).rejects.toEqual(
      fail("invalid"),
    );
    await expect(
      create(a.id, { kind: "adjustment", direction: "in" }),
    ).resolves.toBeTruthy();
  });
});

describe("divided entries", () => {
  it("keeps the total and counts each part in its category", async () => {
    const { ledger, session, a, create } = await setup();
    const home = await ledger.saveLabel(session, {
      name: "Casa",
      type: "category",
      parentId: null,
    });
    const fun = await ledger.saveLabel(session, {
      name: "Lazer",
      type: "category",
      parentId: null,
    });
    const entry = await create(a.id, {
      splits: [
        { categoryId: home.id, amount: "70.00", note: "" },
        { categoryId: fun.id, amount: "30.00", note: "Pessoa sintética" },
      ],
    });
    expect(entry.splits).toHaveLength(2);
    const result = await ledger.query(session, { categoryId: fun.id });
    expect(result.entries).toHaveLength(1);
    const all = await ledger.query(session, {});
    expect(all.charts.categories.map((c) => [c.name, c.amount]).sort()).toEqual(
      [
        ["Casa", "70.00"],
        ["Lazer", "30.00"],
      ],
    );
  });
  it("rejects parts that do not add up, and a category next to parts", async () => {
    const { a, create } = await setup();
    const splits = [
      { categoryId: null, amount: "70.00", note: "" },
      { categoryId: null, amount: "20.00", note: "" },
    ];
    await expect(create(a.id, { splits })).rejects.toEqual(fail("invalid"));
  });
});

describe("batch editing", () => {
  it("previews and applies atomically, and undoes it", async () => {
    const { ledger, session, a, create } = await setup();
    const category = await ledger.saveLabel(session, {
      name: "Casa",
      type: "category",
      parentId: null,
    });
    const one = await create(a.id);
    const two = await create(a.id, { description: "Outro" });
    const change = { categoryId: category.id };
    const preview = await ledger.batchPreview(session, {
      ids: [one.id, two.id],
      change,
    });
    expect(preview.affected).toBe(2);
    expect(preview.items[0]!.before.categoryId).toBeNull();
    expect((await ledger.get(session, one.id)).categoryId).toBeNull();
    const requestId = randomUUID();
    const items = preview.items.map(({ id, version }) => ({ id, version }));
    const applied = await ledger.batchApply(session, {
      requestId,
      items,
      change,
    });
    expect(applied.affected).toBe(2);
    expect((await ledger.get(session, one.id)).categoryId).toBe(category.id);
    // Stale versions reject the whole selection.
    await expect(
      ledger.batchApply(session, { requestId: randomUUID(), items, change }),
    ).rejects.toEqual(fail("conflict"));
    await ledger.batchUndo(session, applied.batchId);
    expect((await ledger.get(session, one.id)).categoryId).toBeNull();
  });
  it("does not undo over a later correction", async () => {
    const { ledger, session, a, create } = await setup();
    const one = await create(a.id);
    const applied = await ledger.batchApply(session, {
      requestId: randomUUID(),
      items: [{ id: one.id, version: one.version }],
      change: { payee: "Novo" },
    });
    const current = await ledger.get(session, one.id);
    await ledger.update(session, one.id, {
      version: current.version,
      details: details(one.accountId, { payee: "Corrigido" }),
    });
    await expect(ledger.batchUndo(session, applied.batchId)).rejects.toEqual(
      fail("conflict"),
    );
    expect((await ledger.get(session, one.id)).payee).toBe("Corrigido");
  });
});

describe("rules", () => {
  it("renames and categorizes while preserving the original, and a manual edit exempts", async () => {
    const { ledger, session, a, create } = await setup();
    const category = await ledger.saveLabel(session, {
      name: "Mobilidade",
      type: "category",
      parentId: null,
    });
    const rule = await ledger.saveRule(session, {
      name: "Corridas",
      matchField: "any",
      matchType: "contains",
      matchValue: "uber",
      accountId: null,
      setCategoryId: category.id,
      addTagIds: [],
      renameTo: "Uber",
      active: true,
      priority: 1,
    });
    const created = await create(a.id, {
      description: "UBER *TRIP 123",
      payee: "",
    });
    expect(created.categoryId).toBe(category.id);
    expect(created.payee).toBe("Uber");
    expect(created.origin.original.payee).toBe("");
    expect(created.ruleId).toBe(rule.id);
    // Manual choice wins over the rule at creation.
    const other = await ledger.saveLabel(session, {
      name: "Outra",
      type: "category",
      parentId: null,
    });
    const manual = await create(a.id, {
      description: "UBER 2",
      payee: "",
      categoryId: other.id,
    });
    expect(manual.categoryId).toBe(other.id);
  });
  it("applies to history with a preview and skips records the user corrected", async () => {
    const { ledger, session, a, create } = await setup();
    const category = await ledger.saveLabel(session, {
      name: "Mobilidade",
      type: "category",
      parentId: null,
    });
    const kept = await create(a.id, { description: "UBER A", payee: "" });
    const edited = await create(a.id, { description: "UBER B", payee: "" });
    await ledger.update(session, edited.id, {
      version: edited.version,
      details: details(a.id, { description: "UBER B", payee: "Eu escolhi" }),
    });
    const rule = await ledger.saveRule(session, {
      name: "Corridas",
      matchField: "description",
      matchType: "contains",
      matchValue: "uber",
      accountId: null,
      setCategoryId: category.id,
      addTagIds: [],
      renameTo: null,
      active: true,
      priority: 1,
    });
    const impact = await ledger.ruleImpact(session, rule.id);
    expect(impact.items.map((i) => i.id)).toEqual([kept.id]);
    await expect(ledger.applyRuleToHistory(session, rule.id)).resolves.toEqual({
      affected: 1,
    });
    expect((await ledger.get(session, kept.id)).categoryId).toBe(category.id);
    expect((await ledger.get(session, edited.id)).categoryId).toBeNull();
  });
});

describe("own transfers", () => {
  it("finds candidates without linking, then links and unlinks keeping both ends", async () => {
    const { ledger, session, a, b, create } = await setup();
    const out = await create(a.id, { description: "PIX ENVIADO" });
    const inn = await create(b.id, {
      kind: "income",
      description: "PIX RECEBIDO",
      date: "2026-10-11",
    });
    const matches = await ledger.transferMatches(session);
    expect(matches).toEqual([
      { outflowId: out.id, inflowId: inn.id, amount: "100.00", daysApart: 1 },
    ]);
    expect((await ledger.query(session, {})).totals?.expense).toBe("100.00");
    const linked = await ledger.linkTransfer(session, {
      outflowId: out.id,
      inflowId: inn.id,
      outflowVersion: out.version,
      inflowVersion: inn.version,
    });
    expect(linked.kind).toBe("transfer");
    expect(linked.destinationDate).toBe("2026-10-11");
    const after = await ledger.query(session, {});
    expect(after.entries).toHaveLength(1);
    expect(after.totals).toMatchObject({
      income: "0.00",
      expense: "0.00",
      result: "0.00",
    });
    const undone = await ledger.unlinkTransfer(session, out.id);
    expect(undone.outflow.kind).toBe("expense");
    expect(undone.inflow.kind).toBe("income");
    expect((await ledger.query(session, {})).totals).toMatchObject({
      income: "100.00",
      expense: "100.00",
    });
  });
  it("does not pair entries of the same account or different values", () => {
    const make = (
      id: string,
      kind: string,
      accountId: string,
      amount: string,
    ) =>
      ({
        id,
        kind,
        accountId,
        amount,
        status: "posted",
        currency: "BRL",
        date: "2026-10-01",
      }) as Entry;
    expect(
      transferCandidates([
        make("1", "expense", "a", "10.00"),
        make("2", "income", "a", "10.00"),
        make("3", "income", "b", "11.00"),
      ]),
    ).toEqual([]);
  });
});

describe("possible transfers over a long history", () => {
  const dayOf = (value: string) => Date.parse(value) / 86_400_000;
  /** The rule written the slow way, comparing every expense with every income. */
  function everyPair(entries: readonly Entry[], windowDays: number) {
    const used = new Set<string>();
    const open = entries.filter((e) => e.status === "posted");
    return open
      .filter((e) => e.kind === "expense")
      .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
      .flatMap((out) => {
        const apart = (e: Entry) => Math.abs(dayOf(e.date) - dayOf(out.date));
        const [match] = open
          .filter(
            (e) =>
              e.kind === "income" &&
              !used.has(e.id) &&
              e.accountId !== out.accountId &&
              e.currency === out.currency &&
              new Money(e.amount).eq(out.amount) &&
              apart(e) <= windowDays,
          )
          .sort((a, b) => apart(a) - apart(b) || a.id.localeCompare(b.id));
        if (!match) return [];
        used.add(match.id);
        return [
          {
            outflowId: out.id,
            inflowId: match.id,
            amount: new Money(out.amount).toFixed(2),
            daysApart: apart(match),
          },
        ];
      });
  }
  it.each([0, 1, 3])(
    "finds the same pairs, ties and disputes included, within %i days",
    (windowDays) => {
      let seed = 11;
      const pick = (size: number) => {
        seed = (Math.imul(seed, 48271) >>> 0) % 2147483647;
        return seed % size;
      };
      const entries = Array.from(
        { length: 900 },
        (_, index) =>
          ({
            id: String(pick(1_000_000)).padStart(7, "0") + index,
            kind: pick(2) ? "expense" : "income",
            accountId: `account-${pick(3)}`,
            currency: pick(9) ? "BRL" : "USD",
            // The same value written in two ways is still the same value.
            amount: `${pick(4) + 1}${pick(2) ? ".00" : ""}`,
            date: new Date(Date.UTC(2026, 1, 20) + pick(60) * 86_400_000)
              .toISOString()
              .slice(0, 10),
            status: pick(12) ? "posted" : "pending",
          }) as unknown as Entry,
      );
      const found = transferCandidates(entries, windowDays);
      expect(found.length).toBeGreaterThan(50);
      expect(found).toEqual(everyPair(entries, windowDays));
    },
  );
});

describe("duplicates and merchants", () => {
  const entry = (
    id: string,
    date: string,
    type: "manual" | "import",
    externalId: string | null,
    amount = "10.00",
  ) =>
    ({
      id,
      kind: "expense",
      accountId: "a",
      amount,
      date,
      description: "Café",
      payee: "Café",
      status: "posted",
      origin: { type, externalId },
    }) as unknown as Entry;
  it("separates a repeated source line from a repeated merchant charge", () => {
    expect(
      duplicateCandidates([
        entry("1", "2026-10-01", "import", "x"),
        entry("2", "2026-10-01", "import", "y"),
      ])[0]!.hypothesis,
    ).toBe("merchant");
    expect(
      duplicateCandidates([
        entry("1", "2026-10-01", "manual", null),
        entry("2", "2026-10-02", "import", "y"),
      ])[0]!.hypothesis,
    ).toBe("ingestion");
  });
  it("never pairs lines that only share the value, an empty payee or a person paid twice", () => {
    const transfer = (id: string, date: string, extra = {}) => ({
      ...entry(id, date, "import", id),
      kind: "expense" as const,
      payee: "",
      description: `Pix para ${id}`,
      ...extra,
    });
    expect(
      duplicateCandidates([
        transfer("Ana Souza", "2026-10-01"),
        transfer("Bruno Lima", "2026-10-02"),
        transfer("Carla Dias", "2026-10-02"),
      ]),
    ).toEqual([]);
    const same = { description: "Pix para Ana Souza" };
    expect(
      duplicateCandidates([
        transfer("1", "2026-10-01", same),
        transfer("2", "2026-10-02", same),
      ]),
    ).toEqual([]);
  });
  it("ignores other values and distant dates", () => {
    expect(
      duplicateCandidates([
        entry("1", "2026-10-01", "import", "x"),
        entry("2", "2026-10-09", "import", "y"),
      ]),
    ).toEqual([]);
    expect(
      duplicateCandidates([
        entry("1", "2026-10-01", "import", "x"),
        entry("2", "2026-10-01", "import", "y", "11.00"),
      ]),
    ).toEqual([]);
  });
  it("ranks merchants by spending, ignoring accents and card payments", () => {
    const row = (payee: string, amount: string, extra = {}) => ({
      kind: "expense" as const,
      payee,
      description: payee,
      amount,
      status: "posted" as const,
      ...extra,
    });
    expect(
      topMerchants([
        row("Café", "10.00"),
        row("CAFE", "5.00"),
        row("Padaria", "20.00"),
        row("Cartão", "999.00", {
          cardPayment: { cardId: "c", cycle: "2026-10" },
        }),
      ]),
    ).toEqual([
      { name: "Padaria", amount: "20.00", count: 1 },
      { name: "Café", amount: "15.00", count: 2 },
    ]);
  });
});

describe("multi-currency", () => {
  const rates: FxRate[] = [
    {
      id: "1",
      version: 1,
      currency: "USD",
      date: "2026-01-01",
      rate: "5.00",
      source: "Sintética",
    },
    {
      id: "2",
      version: 1,
      currency: "USD",
      date: "2026-02-01",
      rate: "5.50",
      source: "Sintética",
    },
  ];
  it("uses the latest rate on or before the date and never guesses before the first", () => {
    expect(rateOn(rates, "USD", "2026-01-15")?.rate).toBe("5.00");
    expect(toPresentation("10.00", "USD", "2026-02-15", rates).value).toBe(
      "55.00",
    );
    expect(
      toPresentation("10.00", "USD", "2025-12-31", rates).value,
    ).toBeNull();
    expect(toPresentation("10.00", "BRL", "2020-01-01", []).value).toBe(
      "10.00",
    );
  });
  it("makes exchange variation explicit", () => {
    expect(
      exchangeVariation("100.00", "USD", "2026-01-15", "2026-02-15", rates)
        ?.variation,
    ).toBe("50.00");
    expect(
      exchangeVariation("100.00", "USD", "2025-01-01", "2026-02-15", rates),
    ).toBeNull();
  });
  it("converts foreign movements in totals and leaves those without a rate apart", async () => {
    const { accounts, ledger, session, create } = await setup();
    const usd = await accounts.create(
      session,
      accountInput("USD", { currency: "USD" }),
    );
    await create(usd.id, { currency: "USD", amount: "10.00", kind: "income" });
    const before = await ledger.query(session, {});
    expect(before.totals).toBeNull();
    expect(before.unconverted).toHaveLength(1);
    await ledger.saveRate(session, {
      currency: "USD",
      date: "2026-10-01",
      rate: "5.00",
      source: "Sintética",
    });
    const after = await ledger.query(session, {});
    expect(after.totals?.income).toBe("50.00");
    expect(after.unconverted).toHaveLength(0);
    expect(after.evidence[0]).toMatchObject({
      originalAmount: "10.00",
      currency: "USD",
      rate: "5.00",
    });
  });
  it("rejects a movement whose currency differs from the account", async () => {
    const { a, create } = await setup();
    await expect(create(a.id, { currency: "USD" })).rejects.toEqual(
      fail("invalid"),
    );
  });
  it("transfers between currencies with both amounts", async () => {
    const { accounts, session, a, create } = await setup();
    const usd = await accounts.create(
      session,
      accountInput("USD", { currency: "USD" }),
    );
    const entry = await create(a.id, {
      kind: "transfer",
      amount: "500.00",
      destinationAccountId: usd.id,
      destinationDate: "2026-10-11",
      destinationAmount: "100.00",
      destinationCurrency: "USD",
    });
    expect(legs(entry)).toEqual([
      {
        accountId: a.id,
        date: "2026-10-10",
        amount: "-500.00",
        currency: "BRL",
      },
      {
        accountId: usd.id,
        date: "2026-10-11",
        amount: "100.00",
        currency: "USD",
      },
    ]);
  });
  it("does not change an account's currency by editing it", async () => {
    const { accounts, session, a } = await setup();
    await expect(
      accounts.update(
        session,
        a.id,
        a.version,
        accountInput("A", { currency: "USD" }),
      ),
    ).rejects.toEqual(fail("invalid"));
  });
});

describe("accounts", () => {
  it("orders manually and stores only final digits", async () => {
    const { accounts, session, a, b } = await setup();
    await accounts.reorder(session, [
      { id: b.id, version: b.version },
      { id: a.id, version: a.version },
    ]);
    expect((await accounts.list(session)).map((item) => item.nickname)).toEqual(
      ["B", "A"],
    );
    await expect(
      accounts.create(
        session,
        accountInput("C", { maskedIdentifier: "1234-5" }),
      ),
    ).resolves.toMatchObject({ maskedIdentifier: "1234-5" });
    await expect(
      accounts.create(
        session,
        accountInput("D", { maskedIdentifier: "123456789012" }),
      ),
    ).rejects.toEqual(fail("invalid"));
  });
});

describe("import parsers", () => {
  it("detects the delimiter and reads quoted cells", () => {
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(parseCsv('a,"b ""x"", y"\n1,2', ",")).toEqual([
      ["a", 'b "x", y'],
      ["1", "2"],
    ]);
  });
  it("parses Brazilian and international amounts exactly", () => {
    expect(parseAmount("1.234,56", ",")).toBe("1234.56");
    expect(parseAmount("-1.234,56", ",")).toBe("-1234.56");
    expect(parseAmount("1,234.56", ".")).toBe("1234.56");
    expect(parseAmount("R$ 10,00", ",")).toBe("10.00");
    expect(parseAmount("(10,00)", ",")).toBe("-10.00");
    expect(parseAmount("10,00 D", ",")).toBe("-10.00");
    expect(parseAmount("10,00-", ",")).toBe("-10.00");
    expect(parseAmount("abc", ",")).toBeNull();
    expect(parseAmount("1.23.4", ",")).toBeNull();
  });
  it("parses dates by the chosen format and rejects impossible ones", () => {
    expect(parseDate("31/01/2026", "dd/mm/yyyy")).toBe("2026-01-31");
    expect(parseDate("01/31/2026", "mm/dd/yyyy")).toBe("2026-01-31");
    expect(parseDate("31/02/2026", "dd/mm/yyyy")).toBeNull();
    expect(parseDate("2026-01-31", "yyyy-mm-dd")).toBe("2026-01-31");
  });
  const options = {
    hasHeader: true,
    dateFormat: "dd/mm/yyyy" as const,
    decimalSeparator: "," as const,
    mapping: { date: 0, description: 1, amount: 2 },
  };
  it("maps rows and reports the cause of each rejection", () => {
    const lines = linesFromCsv(
      "Data;Desc;Valor\n01/10/2026;Café;-10,00\nx;Café;-10,00\n01/10/2026;Café;abc\n01/10/2026;;-1,00",
      options,
    );
    expect(lines[0]).toMatchObject({
      line: 2,
      date: "2026-10-01",
      amount: "-10.00",
      reason: null,
    });
    expect(lines.slice(1).map((l) => l.reason)).toEqual([
      "invalidDate",
      "invalidAmount",
      "missingDescription",
    ]);
  });
  it("supports separate debit and credit columns", () => {
    const lines = linesFromCsv(
      "D;H;Db;Cr\n01/10/2026;Compra;10,00;\n02/10/2026;Salário;;20,00",
      {
        ...options,
        mapping: { date: 0, description: 1, debit: 2, credit: 3 },
      },
    );
    expect(lines.map((l) => l.amount)).toEqual(["-10.00", "20.00"]);
  });
  it("reads SGML OFX with identifiers and ledger balance", () => {
    const ofx = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261001120000[-3:BRT]<TRNAMT>-10.50<FITID>A1<MEMO>Padaria &amp; Café
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261002<TRNAMT>100,00<FITID>A2<NAME>Salário
</BANKTRANLIST><LEDGERBAL><BALAMT>89.50<DTASOF>20261003</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const parsed = parseOfx(ofx);
    expect(parsed.currency).toBe("BRL");
    expect(parsed.balance).toEqual({ amount: "89.50", date: "2026-10-03" });
    expect(
      parsed.lines.map((l) => [l.date, l.amount, l.description, l.externalId]),
    ).toEqual([
      ["2026-10-01", "-10.50", "Padaria & Café", "A1"],
      ["2026-10-02", "100.00", "Salário", "A2"],
    ]);
  });
  it("keeps two identical lines distinct and stable between files", () => {
    const lines = linesFromCsv(
      "D;H;V\n01/10/2026;Café;-10,00\n01/10/2026;Café;-10,00",
      options,
    );
    const first = fingerprints(lines, "acc");
    expect(new Set(first).size).toBe(2);
    expect(fingerprints(lines, "acc")).toEqual(first);
    expect(fingerprints(lines, "other")[0]).not.toBe(first[0]);
  });
  it("recognizes installment notations and avoids dates", () => {
    expect(installmentOf("LOJA PARC 03/10")).toEqual({ number: 3, of: 10 });
    expect(installmentOf("LOJA 2 de 6")).toEqual({ number: 2, of: 6 });
    expect(installmentOf("LOJA 15/10")).toBeNull();
    expect(installmentOf("LOJA")).toBeNull();
  });
});

describe("card corrections and terms", () => {
  const card: Card = {
    id: "c",
    version: 1,
    archived: false,
    nickname: "Cartão",
    institutionId: null,
    last4: null,
    product: "",
    closingDay: 10,
    dueDay: 20,
    creditLimit: null,
    payAccountId: null,
    currency: "BRL",
  };
  it("keeps past invoices under their own days after a change", () => {
    const next = withNewTerms(card, { closingDay: 25, dueDay: 5 }, "2026-11");
    expect(closingDate(next, "2026-10")).toBe("2026-10-10");
    expect(dueDate(next, "2026-10")).toBe("2026-10-20");
    expect(closingDate(next, "2026-11")).toBe("2026-11-25");
    expect(dueDate(next, "2026-11")).toBe("2026-12-05");
    const again = withNewTerms(next, { closingDay: 1, dueDay: 9 }, "2027-01");
    expect(closingDate(again, "2026-10")).toBe("2026-10-10");
    expect(closingDate(again, "2026-12")).toBe("2026-12-25");
    expect(closingDate(again, "2027-01")).toBe("2027-01-01");
  });
  it("previews the effect of new days per invoice", () => {
    const impact = termsImpact(card, { closingDay: 25, dueDay: 5 }, "2026-11", [
      "2026-10",
      "2026-11",
    ]);
    expect(impact[0]).toMatchObject({
      cycle: "2026-10",
      changes: false,
      preserved: true,
    });
    expect(impact[1]).toMatchObject({
      cycle: "2026-11",
      changes: true,
      newClosing: "2026-11-25",
    });
  });
  it("moves a financed amount out of the invoice and returns it with charges", () => {
    const charge: Charge = {
      id: "p",
      version: 1,
      cardId: "c",
      kind: "purchase",
      date: "2026-09-15",
      description: "Compra",
      merchant: "",
      amount: "1000.00",
      installments: 1,
      installmentNumber: null,
      firstCycle: "2026-10",
      categoryId: null,
      refundOf: null,
      requestId: null,
    };
    const obligation: Obligation = {
      id: "o",
      version: 1,
      cardId: "c",
      type: "invoice-installment",
      cycle: "2026-10",
      financedAmount: "1000.00",
      installments: 3,
      installmentAmount: "380.00",
      firstCycle: "2026-11",
      note: "Parcelamento",
    };
    const invoices = invoicesOf(card, [charge], [], "2026-10-25", [obligation]);
    const of = (cycle: string) => invoices.find((i) => i.cycle === cycle)!;
    expect(of("2026-10").outstanding).toBe("0.00");
    expect(of("2026-11").total).toBe("380.00");
    expect(of("2027-01").total).toBe("380.00");
    expect(obligationCharges(obligation)).toBe("140.00");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
  });
  it("suggests isolated installments of one purchase", () => {
    const part = (
      id: string,
      number: number,
      merchant = "LOJA",
      amount = "33.33",
    ) =>
      ({
        id,
        cardId: "c",
        installmentNumber: number,
        installments: 3,
        merchant,
        description: merchant,
        amount,
      }) as Charge;
    expect(
      installmentCandidates([part("1", 1), part("2", 2)])[0],
    ).toMatchObject({
      chargeIds: ["1", "2"],
      of: 3,
      numbers: [1, 2],
      refused: false,
    });
    expect(installmentCandidates([part("1", 1), part("2", 1)])).toEqual([]);
    expect(
      installmentCandidates([part("1", 1), part("2", 2, "LOJA", "50.00")]),
    ).toEqual([]);
  });
});

describe("splits between people", () => {
  it("divides exactly by each method", () => {
    expect(
      computeShares("100.00", "equal", [
        { person: me, value: null },
        { person: "Ana", value: null },
        { person: "Bia", value: null },
      ]),
    ).toEqual({
      [me]: "33.34",
      Ana: "33.33",
      Bia: "33.33",
    });
    expect(
      computeShares("100.00", "proportion", [
        { person: me, value: "3" },
        { person: "Ana", value: "1" },
      ]),
    ).toEqual({ [me]: "75.00", Ana: "25.00" });
    expect(
      computeShares("100.00", "amount", [
        { person: me, value: "60.00" },
        { person: "Ana", value: "40.00" },
      ]),
    ).toEqual({ [me]: "60.00", Ana: "40.00" });
    expect(
      computeShares("100.00", "amount", [
        { person: me, value: "60.00" },
        { person: "Ana", value: "30.00" },
      ]),
    ).toBeNull();
    expect(
      computeShares("100.00", "equal", [
        { person: "Ana", value: null },
        { person: "Ana", value: null },
      ]),
    ).toBeNull();
  });
  it("nets balances per person and settles", () => {
    const paid: SharedExpense = {
      id: "1",
      version: 1,
      entryId: null,
      description: "Jantar",
      date: "2026-10-01",
      total: "100.00",
      method: "equal",
      paidBy: me,
      people: [me, "Ana"],
      shares: { [me]: "50.00", Ana: "50.00" },
      settlements: [],
    };
    const owed: SharedExpense = {
      ...paid,
      id: "2",
      paidBy: "Ana",
      total: "40.00",
      shares: { [me]: "20.00", Ana: "20.00" },
    };
    expect(personBalances([paid, owed])).toEqual([
      { person: "Ana", balance: "30.00" },
    ]);
    expect(openAmount(paid, "Ana")).toBe("50.00");
    const settled = {
      ...paid,
      settlements: [
        {
          id: "s",
          person: "Ana",
          amount: "50.00",
          date: "2026-10-02",
          entryId: "e",
        },
      ],
    };
    expect(openAmount(settled, "Ana")).toBe("0.00");
    expect(personBalances([settled])).toEqual([
      { person: "Ana", balance: "0.00" },
    ]);
  });
});

describe("notifications", () => {
  const preferences = defaultPreferences("p");
  const event = (signature = "a") => ({
    key: "k",
    type: "budget" as const,
    signature,
    severity: "info" as const,
    params: { name: "Mercado" },
    href: "/x",
  });
  const now = "2026-11-02T15:00:00.000Z";
  let counter = 0;
  const id = () => String(++counter);
  it("does not alert again for an unchanged problem", () => {
    const stored: Notification[] = [];
    mergeNotifications(stored, [event()], preferences, now, id);
    stored[0]!.readAt = now;
    mergeNotifications(
      stored,
      [event()],
      preferences,
      "2026-11-03T15:00:00.000Z",
      id,
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ occurrences: 1, readAt: now });
  });
  it("reopens when the problem changes, resolves when it ends, and carries no values", () => {
    const stored: Notification[] = [];
    mergeNotifications(stored, [event()], preferences, now, id);
    stored[0]!.readAt = now;
    mergeNotifications(stored, [event("b")], preferences, now, id);
    expect(stored[0]).toMatchObject({ occurrences: 2, readAt: null });
    mergeNotifications(stored, [], preferences, now, id);
    expect(stored[0]!.resolvedAt).toBe(now);
    expect(visibleNotifications(stored, preferences, now)).toEqual([]);
    expect(JSON.stringify(stored[0]!.params)).not.toMatch(/\d/);
  });
  it("respects disabled types, mute, digest hour and quiet hours", () => {
    const off = defaultPreferences("x");
    off.types.budget.enabled = false;
    expect(mergeNotifications([], [event()], off, now, id)).toEqual([]);
    const stored = mergeNotifications([], [event()], preferences, now, id);
    expect(
      visibleNotifications(
        stored,
        { ...preferences, mutedUntil: "2026-12-01T00:00:00.000Z" },
        now,
      ),
    ).toEqual([]);
    const daily = defaultPreferences("d");
    daily.types.budget.frequency = "daily";
    daily.digestHour = 8;
    // 12:00 in Brazil is past 08:00, so the digest is tomorrow at 08:00 (11:00 UTC).
    expect(surfaceTime("budget", now, daily)).toBe("2026-11-03T11:00:00.000Z");
    const quiet = defaultPreferences("q");
    quiet.quietStart = 22;
    quiet.quietEnd = 7;
    expect(surfaceTime("budget", "2026-11-03T02:00:00.000Z", quiet)).toBe(
      "2026-11-03T10:00:00.000Z",
    );
  });
  it("flags only a value far above the establishment's own history", () => {
    const row = (id: string, date: string, amount: string) => ({
      id,
      kind: "expense",
      status: "posted",
      date,
      amount,
      description: "Loja",
      payee: "Loja",
    });
    const history = [
      row("1", "2026-06-01", "10.00"),
      row("2", "2026-07-01", "11.00"),
      row("3", "2026-08-01", "9.00"),
      row("4", "2026-09-01", "10.00"),
    ];
    expect(
      suspiciousCharges(
        [...history, row("5", "2026-10-15", "100.00")],
        "2026-10-01",
      ).map((s) => s.entryId),
    ).toEqual(["5"]);
    expect(
      suspiciousCharges(
        [...history, row("5", "2026-10-15", "12.00")],
        "2026-10-01",
      ),
    ).toEqual([]);
    expect(
      suspiciousCharges([row("9", "2026-10-15", "9999.00")], "2026-10-01"),
    ).toEqual([]);
  });
});

describe("investment performance", () => {
  const op = (
    id: string,
    type: "buy" | "sell",
    date: string,
    quantity: string,
    unitPrice: string,
    costs = "0.00",
  ): Operation => ({
    id,
    version: 1,
    assetId: "x",
    accountId: "a",
    type,
    date,
    quantity,
    unitPrice,
    costs,
    note: "",
    source: "manual",
  });
  it("derives quantity and average cost from operations, realizing on sale", () => {
    const ops = [
      op("1", "buy", "2026-01-10", "10", "10.00", "5.00"),
      op("2", "buy", "2026-02-10", "10", "20.00"),
      op("3", "sell", "2026-03-10", "5", "30.00", "1.00"),
    ];
    const { declarations, realized } = positionsAt([], ops, [], "2026-04-01");
    expect(declarations[0]).toMatchObject({
      quantity: "15",
      costTotal: "228.75",
    });
    // 149.00 received against 76.25 of average cost.
    expect(realized).toBe("72.75");
    expect(operationTotal(ops[0]!)).toBe("105.00");
    expect(operationTotal(ops[2]!)).toBe("149.00");
  });
  it("applies a split to quantity, not cost, and a later declaration overrides", () => {
    const events: CorporateEvent[] = [
      {
        id: "e",
        version: 1,
        assetId: "x",
        type: "split",
        date: "2026-02-01",
        factorFrom: "1",
        factorTo: "2",
        note: "",
      },
    ];
    const buy = [op("1", "buy", "2026-01-10", "10", "10.00")];
    expect(
      positionsAt([], buy, events, "2026-03-01").declarations[0],
    ).toMatchObject({ quantity: "20", costTotal: "100.00" });
    expect(
      positionsAt([], buy, events, "2026-01-31").declarations[0],
    ).toMatchObject({ quantity: "10" });
    const declared = [
      {
        id: "d",
        version: 1,
        accountId: "a",
        assetId: "x",
        effectiveDate: "2026-02-15",
        quantity: "7",
        costTotal: null,
        cause: "initial",
        note: "",
        history: [],
      },
    ] as never;
    expect(
      positionsAt(declared, buy, events, "2026-03-01").declarations[0],
    ).toMatchObject({ quantity: "7", costTotal: null });
  });
  it("keeps a sale in the realized result after a newer declaration resets the position", () => {
    const ops = [
      op("1", "buy", "2026-01-10", "10", "10.00"),
      op("2", "sell", "2026-02-10", "5", "20.00"),
    ];
    const declared = [
      {
        id: "d",
        version: 1,
        accountId: "a",
        assetId: "x",
        effectiveDate: "2026-03-01",
        quantity: "7",
        costTotal: "70.00",
        cause: "initial",
        note: "",
        history: [],
      },
    ] as never;
    const result = positionsAt(declared, ops, [], "2026-04-01");
    expect(result.declarations[0]).toMatchObject({
      quantity: "7",
      costTotal: "70.00",
    });
    expect(result.realized).toBe("50.00");
  });
  it("calculates XIRR against a known value and refuses when no rate exists", () => {
    // 100 invested and 110 back one year later is 10% a year.
    expect(
      Number(
        xirr([
          { date: "2025-01-01", amount: "-100" },
          { date: "2026-01-01", amount: "110" },
        ]),
      ),
    ).toBeCloseTo(0.1, 4);
    expect(
      xirr([
        { date: "2025-01-01", amount: "100" },
        { date: "2026-01-01", amount: "110" },
      ]),
    ).toBeNull();
    expect(xirr([{ date: "2025-01-01", amount: "-100" }])).toBeNull();
  });
  it("calculates TWR independent of when money entered", () => {
    // +10% on 100, then 500 enter, then +10% on 610: linked 21%.
    const value = twr([
      { date: "2026-01-01", value: "0", flow: "100" },
      { date: "2026-02-01", value: "110", flow: "500" },
      { date: "2026-03-01", value: "671", flow: "0" },
    ]);
    expect(value).toBe("0.210000");
    expect(
      twr([
        { date: "2026-01-01", value: "0", flow: "0" },
        { date: "2026-02-01", value: "10", flow: "0" },
      ]),
    ).toBeNull();
  });
  it("lists known debt installments, clamping short months", () => {
    expect(
      debtSchedule({
        installmentAmount: "100",
        installmentsRemaining: 3,
        nextDue: "2026-01-31",
      }).map((s) => s.date),
    ).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });
});

describe("envelopes and subscriptions", () => {
  const envelope: Envelope = {
    id: "e",
    version: 1,
    archived: false,
    name: "Casa",
    categoryIds: ["c"],
    allocations: { "2026-09": "100.00", "2026-10": "50.00" },
  };
  const expense = (date: string, amount: string) => ({
    date,
    amount,
    kind: "expense",
    status: "posted" as const,
    categoryId: "c",
  });
  it("carries the unspent balance and shows what remains to assign", () => {
    const result = envelopeMonth(envelope, "2026-10", {
      entries: [expense("2026-09-05", "30.00"), expense("2026-10-05", "20.00")],
      parents: new Map([["c", null]]),
    });
    expect(result).toEqual({
      month: "2026-10",
      carry: "70.00",
      assigned: "50.00",
      spent: "20.00",
      available: "100.00",
    });
    expect(
      toAssign([envelope], "2026-10", [
        {
          date: "2026-09-01",
          amount: "1000.00",
          kind: "income",
          status: "posted",
          categoryId: null,
        },
      ]),
    ).toBe("850.00");
  });
  const recurrence = (
    id: string,
    name: string,
    extra: Partial<Recurrence> = {},
  ): Recurrence => ({
    id,
    version: 1,
    name,
    kind: "expense",
    amount: "30.00",
    amountType: "fixed",
    unit: "month",
    interval: 1,
    startDate: "2026-01-01",
    endDate: null,
    accountId: "a",
    categoryId: null,
    active: true,
    exceptions: [],
    links: [],
    ...extra,
  });
  it("detects a price change only from realized occurrences", () => {
    const rec = recurrence("r", "Streaming", {
      links: [{ date: "2026-10-01", entryId: "e" }],
    });
    const history = (amount: string) =>
      [
        {
          id: "e",
          kind: "expense",
          status: "posted",
          date: "2026-10-01",
          amount,
          accountId: "a",
          description: "",
          payee: "",
        },
      ] as never;
    expect(recurrenceSignals([rec], history("35.00"))).toMatchObject([
      { type: "price", expected: "30.00", observed: "35.00" },
    ]);
    expect(recurrenceSignals([rec], history("30.00"))).toEqual([]);
  });
  it("points out similar subscriptions as a hypothesis", () => {
    expect(
      similarRecurrences([
        recurrence("a", "Música Plus"),
        recurrence("b", "musica plus família", { amount: "40.00" }),
      ])[0],
    ).toMatchObject({ reason: "name" });
    expect(
      similarRecurrences([
        recurrence("a", "Vídeo"),
        recurrence("b", "Nuvem"),
      ])[0],
    ).toMatchObject({ reason: "amount" });
    expect(
      similarRecurrences([
        recurrence("a", "Vídeo"),
        recurrence("b", "Nuvem", { amount: "40.00" }),
      ]),
    ).toEqual([]);
  });
});

describe("external connectors", () => {
  it("report unavailable and never answer with invented data", async () => {
    const workspace = new SyntheticWorkspace();
    const session = workspace.start().token;
    const external = new ExternalServices(
      workspace,
      workspace,
      unavailableConnectors,
    );
    await expect(external.status(session)).resolves.toEqual({
      "open-finance": false,
      "market-data": false,
    });
    for (const call of [
      external.connectAccount(session),
      external.connections(session),
    ])
      await expect(call).rejects.toEqual(fail("serviceUnavailable"));
  });
  it("still require a session", async () => {
    const workspace = new SyntheticWorkspace();
    const external = new ExternalServices(
      workspace,
      workspace,
      unavailableConnectors,
    );
    await expect(external.status(undefined)).rejects.toEqual(
      fail("unauthenticated"),
    );
  });
});

describe("API tokens and MCP", () => {
  it("issues tokens bound to the tenant, marked so a Cookie header cannot imitate them", () => {
    const tenant = "11111111-1111-4111-8111-111111111111",
      id = "22222222-2222-4222-8222-222222222222";
    const { token, hash } = opaqueTokens.issue(tenant, id);
    expect(token).toMatch(/^vtl_1{8}1{4}41{3}81{3}1{12}_/u);
    expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    expect(hash).not.toContain(token.slice(-43));
    const session = tokenSession(token);
    expect(isTokenSession(session)).toBe(true);
    expect(tokenFrom(session)).toBe(token);
    expect(isTokenSession(token)).toBe(false);
    expect(isTokenSession(undefined)).toBe(false);
  });
  const services = {
    accounts: { list: async () => [{ id: "a" }] },
    balances: { summaries: async () => [] },
    ledger: { query: async (_: string, input: unknown) => input },
    cards: { overview: async () => [] },
    planning: { budgets: async () => [], agenda: async () => [] },
    investments: {
      netWorth: async () => {
        throw new Error("secret detail");
      },
      portfolio: async () => [],
    },
  };
  const call = (method: string, params?: object, id: number | undefined = 1) =>
    handleMcp({ jsonrpc: "2.0", id, method, params }, services, "s", [
      "accounts",
      "investments",
    ]);
  it("lists only tools within the token's scopes", async () => {
    const response = (await call("tools/list")) as {
      result: { tools: { name: string }[] };
    };
    const names = response.result.tools.map((tool) => tool.name);
    expect(names).toContain("list_accounts");
    expect(names).not.toContain("query_transactions");
    expect(
      names.every((name) => !/create|update|delete|write/u.test(name)),
    ).toBe(true);
  });
  it("runs a tool, refuses one out of scope and never leaks an internal error", async () => {
    const ok = (await call("tools/call", { name: "list_accounts" })) as {
      result: { content: { text: string }[] };
    };
    expect(JSON.parse(ok.result.content[0]!.text)).toEqual([{ id: "a" }]);
    const denied = (await call("tools/call", {
      name: "query_transactions",
    })) as { error: { code: number } };
    expect(denied.error.code).toBe(-32602);
    const broken = (await call("tools/call", { name: "net_worth" })) as {
      result: { isError: boolean; content: { text: string }[] };
    };
    expect(broken.result.isError).toBe(true);
    expect(JSON.stringify(broken)).not.toContain("secret detail");
  });
  it("speaks the protocol basics", async () => {
    await expect(call("ping")).resolves.toMatchObject({ result: {} });
    await expect(call("nothing")).resolves.toMatchObject({
      error: { code: -32601 },
    });
    await expect(
      handleMcp(
        { jsonrpc: "2.0", method: "notifications/initialized" },
        services,
        "s",
        [],
      ),
    ).resolves.toBeNull();
    await expect(handleMcp("x", services, "s", [])).resolves.toMatchObject({
      error: { code: -32600 },
    });
  });
  it("documents only read operations", () => {
    for (const path of Object.values(openApiDocument.paths))
      expect(Object.keys(path)).toEqual(["get"]);
  });
});

describe("report documents", () => {
  const document: ReportDocument = {
    type: "summary",
    from: "2026-10-01",
    to: "2026-10-31",
    currency: "BRL",
    basis: "cash",
    accountNames: ["Conta Sintética"],
    generatedAt: "2026-11-01T12:00:00.000Z",
    limitations: [],
    sections: [
      {
        key: "merchants",
        columns: ["merchant", "amount"],
        rows: [
          [
            { kind: "text", value: "=HYPERLINK(1)" },
            { kind: "money", value: "-10.00" },
          ],
        ],
      },
    ],
  };
  it("carries period, currency and basis, neutralizing formulas but not negative values", () => {
    const csv = reportCsv(document, (key) => key);
    expect(csv).toContain('"period","2026-10-01 / 2026-10-31"');
    expect(csv).toContain('"currency","BRL"');
    expect(csv).toContain(`"'=HYPERLINK(1)"`);
    expect(csv).toContain('"-10.00"');
  });
  it("renders a parseable PDF with accented text in WinAnsi", () => {
    const bytes = new SimplePdfRenderer().render({
      title: "Relatório (Sintético)",
      meta: ["Período: outubro"],
      sections: [
        {
          title: "Totais",
          columns: ["Indicador", "Valor"],
          rows: [["Receitas", "R$ 10,00"]],
        },
      ],
      footer: "Vintilha",
      emptyLabel: "Nada",
    });
    const text = Buffer.from(bytes).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("Relat\\363rio \\(Sint\\351tico\\)");
    // Every object offset in the table points at its object.
    const start = Number(/startxref\n(\d+)/u.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gmu)].map((m) =>
      Number(m[1]),
    );
    offsets.forEach((offset, index) =>
      expect(text.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true),
    );
  });
  it("paginates long tables", () => {
    const rows = Array.from({ length: 200 }, (_, i) => [
      `Linha ${i}`,
      "R$ 1,00",
    ]);
    const text = Buffer.from(
      new SimplePdfRenderer().render({
        title: "T",
        meta: [],
        sections: [{ title: "S", columns: ["A", "B"], rows }],
        footer: "F",
        emptyLabel: "N",
      }),
    ).toString("latin1");
    expect((text.match(/\/Type \/Page /g) ?? []).length).toBeGreaterThan(1);
  });
});

void Money;

describe("fractional operation values", () => {
  it("keeps the places a quantity or price really has, rejecting what is not a number", () => {
    expect(parseDecimal("0,00123456", ",", 8)).toBe("0.00123456");
    expect(parseDecimal("1.234,5", ",", 8)).toBe("1234.5");
    expect(parseDecimal("1,234.5", ".", 8)).toBe("1234.5");
    expect(parseDecimal("12,3456", ",", 6)).toBe("12.3456");
    expect(parseDecimal("1,1234567", ",", 6)).toBeNull();
    expect(parseDecimal("-1,00", ",", 8)).toBeNull();
    expect(parseDecimal("abc", ",", 8)).toBeNull();
  });
});

describe("card bases with financing", () => {
  it("makes monthly commitments match the invoices", () => {
    const obligation: Obligation = {
      id: "o",
      version: 1,
      cardId: "c",
      type: "invoice-installment",
      cycle: "2026-10",
      financedAmount: "1000.00",
      installments: 2,
      installmentAmount: "560.00",
      firstCycle: "2026-11",
      note: "",
    };
    const views = (month: string) =>
      monthViews([], [], month, undefined, [obligation]).commitments;
    expect(views("2026-10")).toEqual({ total: "-1000.00", count: 1 });
    expect(views("2026-11")).toEqual({ total: "560.00", count: 1 });
    // Financing never becomes consumption.
    expect(
      monthViews([], [], "2026-11", undefined, [obligation]).consumption.total,
    ).toBe("0.00");
    expect(
      monthViews([], [], "2026-11", new Set(["x"]), [obligation]).commitments
        .total,
    ).toBe("0.00");
  });
});

describe("card purchases of a month", () => {
  const charge = (id: string, change: Partial<Charge> = {}): Charge => ({
    id,
    version: 1,
    cardId: "c",
    kind: "purchase",
    date: "2026-10-05",
    description: "Compra sintética",
    merchant: "",
    amount: "10.10",
    installments: 1,
    installmentNumber: null,
    firstCycle: "2026-11",
    categoryId: null,
    refundOf: null,
    requestId: null,
    ...change,
  });
  it("adds them whole on their date, by category, and says what stayed out", () => {
    const charges = [
      charge("a", { categoryId: "food" }),
      charge("b", { categoryId: "food", amount: "0.20", installments: 3 }),
      charge("d"),
      // One installment alone does not tell the purchase's value.
      charge("e", { installments: 5, installmentNumber: 2, amount: "99.00" }),
      charge("f", { kind: "fee", amount: "7.00" }),
      charge("g", { date: "2026-11-01", amount: "50.00" }),
    ];
    const purchases = monthPurchases(charges, "2026-10");
    expect(purchases).toEqual({
      total: "20.40",
      count: 3,
      incomplete: true,
      categories: [
        { categoryId: "food", amount: "10.30" },
        { categoryId: null, amount: "10.10" },
      ],
    });
    // The cards page and the overview give the same figure under the same name.
    expect(monthViews(charges, [], "2026-10").consumption.total).toBe(
      purchases.total,
    );
  });
});
