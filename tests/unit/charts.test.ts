import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { movementCharts } from "@/modules/transactions/domain/charts";
import type {
  Evidence,
  EntryDetails,
} from "@/modules/transactions/domain/ledger";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";

const leg = (
  entryId: string,
  date: string,
  amount: string,
  kind: Evidence["kind"],
): Evidence => ({
  entryId,
  date,
  amount,
  kind,
  accountId: "synthetic-account",
});
describe("RF-06 exact chart aggregates", () => {
  it("has no invented buckets or zero series without movements", () => {
    expect(movementCharts([], new Map())).toEqual({
      monthly: [],
      categories: [],
    });
    expect(
      movementCharts(
        [leg("own-transfer", "2026-10-01", "100.00", "transfer")],
        new Map(),
      ),
    ).toEqual({ monthly: [], categories: [] });
  });
  it("groups decimal cents and excludes own transfers from income and expenses", () => {
    const data = movementCharts(
      [
        leg("income-a", "2026-10-01", "0.10", "income"),
        leg("income-b", "2026-10-31", "0.20", "income"),
        leg("expense-a", "2026-10-31", "-0.10", "expense"),
        leg("expense-b", "2026-10-31", "-0.01", "expense"),
        leg("expense-c", "2026-12-01", "-0.10", "expense"),
        leg("transfer-a", "2026-11-01", "-100.00", "transfer"),
        leg("transfer-b", "2026-11-02", "100.00", "transfer"),
      ],
      new Map([
        [
          "expense-a",
          { categoryId: "category-a", name: "Categoria Sintética" },
        ],
        [
          "expense-c",
          { categoryId: "category-a", name: "Categoria Sintética" },
        ],
      ]),
    );
    expect(data.monthly).toEqual([
      {
        month: "2026-10",
        income: "0.30",
        expense: "0.11",
        incomeIds: ["income-a", "income-b"],
        expenseIds: ["expense-a", "expense-b"],
      },
      {
        month: "2026-12",
        income: "0.00",
        expense: "0.10",
        incomeIds: [],
        expenseIds: ["expense-c"],
      },
    ]);
    expect(data.categories).toEqual([
      {
        categoryId: "category-a",
        name: "Categoria Sintética",
        amount: "0.20",
        entryIds: ["expense-a", "expense-c"],
      },
      { categoryId: null, name: null, amount: "0.01", entryIds: ["expense-b"] },
    ]);
  });
  it("preserves cents in large totals, with fixed independent expectations", () => {
    const data = movementCharts(
      [
        leg("large-a", "2026-10-01", "-999999999999.99", "expense"),
        leg("large-b", "2026-10-02", "-999999999999.99", "expense"),
      ],
      new Map(),
    );
    expect(data.monthly[0]?.expense).toBe("1999999999999.98");
    expect(data.categories[0]?.amount).toBe("1999999999999.98");
  });
});
async function setup() {
  const workspace = new SyntheticWorkspace();
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-01T12:00:00.000Z",
  });
  const a = workspace.start().token,
    b = workspace.start().token;
  const details = {
    nickname: "Conta Sintética A",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  };
  const source = await accounts.create(a, details),
    destination = await accounts.create(a, {
      ...details,
      nickname: "Conta Sintética B",
      institutionId: "itau",
    }),
    foreign = await accounts.create(b, {
      ...details,
      nickname: "Outro Usuário Sintético",
    });
  const entry: EntryDetails = {
    kind: "expense",
    amount: "10.20",
    currency: "BRL",
    accountId: source.id,
    destinationAccountId: null,
    date: "2026-10-31",
    destinationDate: null,
    description: "Despesa Sintética",
    payee: "",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
  };
  const create = (change: Partial<EntryDetails> = {}, token = a) =>
    ledger.create(token, {
      requestId: randomUUID(),
      details: { ...entry, ...change },
    });
  return {
    workspace,
    accounts,
    ledger,
    a,
    b,
    source,
    destination,
    foreign,
    entry,
    create,
  };
}
describe("RF-06 chart use cases and tenant isolation", () => {
  it("filters posted data before aggregation and keeps valid foreign IDs isolated", async () => {
    const { ledger, a, b, source, destination, foreign, create, entry } =
      await setup();
    const category = await ledger.saveLabel(a, {
      name: "Categoria Só A",
      type: "category",
      parentId: null,
    });
    const known = await create({ categoryId: category.id });
    await create({ status: "pending", amount: "50.00" });
    await create({
      accountId: destination.id,
      amount: "20.00",
      date: "2026-11-01",
    });
    await create({ accountId: foreign.id, amount: "99.99" }, b);
    const one = await ledger.query(a, {
      accountId: source.id,
      from: "2026-10-31",
      to: "2026-10-31",
    });
    expect(one.charts.monthly[0]).toMatchObject({
      month: "2026-10",
      expense: "10.20",
      expenseIds: [known.id],
    });
    expect(
      (await ledger.query(a, { institutionId: "itau" })).charts.monthly[0]
        ?.expense,
    ).toBe("20.00");
    expect((await ledger.query(b)).charts.categories[0]).toMatchObject({
      name: null,
      amount: "99.99",
    });
    expect(JSON.stringify((await ledger.query(b)).charts)).not.toContain(
      "Categoria Só A",
    );
    await expect(
      ledger.query(b, { accountId: source.id }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      ledger.query(b, { categoryId: category.id }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      ledger.update(b, known.id, {
        version: 1,
        details: { ...entry, accountId: foreign.id },
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    expect((await ledger.query(a, { to: "2026-09-30" })).charts).toEqual({
      monthly: [],
      categories: [],
    });
  });
  it("adds subcategories to their group, and opens the group when it is the one chosen", async () => {
    const { ledger, a, create } = await setup();
    const save = (name: string, parentId: string | null) =>
      ledger.saveLabel(a, { name, type: "category", parentId });
    const group = await save("Grupo Sintético", null);
    const one = await save("Parte Um", group.id);
    const two = await save("Parte Dois", group.id);
    await create({ categoryId: one.id });
    await create({ categoryId: two.id });
    await create({ categoryId: group.id });
    await create({ categoryId: null });
    const totals = async (filters = {}) =>
      Object.fromEntries(
        (await ledger.query(a, filters)).charts.categories.map((item) => [
          item.name,
          item.amount,
        ]),
      );
    expect(await totals()).toEqual({
      "Grupo Sintético": "30.60",
      null: "10.20",
    });
    expect(await totals({ categoryId: group.id })).toEqual({
      "Grupo Sintético": "10.20",
      "Parte Um": "10.20",
      "Parte Dois": "10.20",
    });
    expect(await totals({ categoryId: one.id })).toEqual({
      "Parte Um": "10.20",
    });
  });
  it("recomputes after corrections, category renames and pending posting without stale or duplicated evidence", async () => {
    const { ledger, a, create, entry } = await setup();
    const category = await ledger.saveLabel(a, {
      name: "Categoria Original Sintética",
      type: "category",
      parentId: null,
    });
    const known = await create({ categoryId: category.id, status: "pending" });
    expect((await ledger.query(a)).charts.monthly).toEqual([]);
    await ledger.update(a, known.id, {
      version: 1,
      details: {
        ...entry,
        categoryId: category.id,
        amount: "20.30",
        status: "posted",
      },
    });
    await ledger.saveLabel(
      a,
      {
        name: "Categoria Corrigida Sintética",
        type: "category",
        parentId: null,
      },
      category.id,
      1,
    );
    const result = await ledger.query(a);
    expect(result.charts.monthly[0]).toMatchObject({
      expense: "20.30",
      expenseIds: [known.id],
    });
    expect(result.charts.categories).toEqual([
      {
        categoryId: category.id,
        name: "Categoria Corrigida Sintética",
        amount: "20.30",
        entryIds: [known.id],
      },
    ]);
    expect((await ledger.get(a, known.id)).origin.original.amount).toBe(
      "10.20",
    );
  });
  it("provides a true uncategorized drill-down while retaining other filters", async () => {
    const { ledger, a, create, source } = await setup();
    const category = await ledger.saveLabel(a, {
      name: "Categoria Sintética",
      type: "category",
      parentId: null,
    });
    const unclassified = await create();
    await create({ categoryId: category.id, amount: "30.00" });
    const selected = await ledger.query(a, {
      categoryId: uncategorizedCategory,
      accountId: source.id,
      status: "posted",
      kind: "expense",
      to: "2026-10-31",
    });
    expect(selected.entries.map((e) => e.id)).toEqual([unclassified.id]);
    expect(selected.charts.categories[0]?.amount).toBe("10.20");
    expect(selected.totals?.expense).toBe("10.20");
  });
});
