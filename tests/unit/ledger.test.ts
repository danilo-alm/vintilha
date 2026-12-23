import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import {
  evidenceOf,
  legs,
  Money,
  summarize,
  transferBoundaryOf,
  type EntryDetails,
} from "@/modules/transactions/domain/ledger";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import { formatMoney } from "@/lib/format-money";

// Independent reader checks exported cells, including commas, quotes and signs.
function csvRows(csv: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  const text = csv.replace(/^\uFEFF/u, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && ch === ",") {
      row.push(value);
      value = "";
    } else if (!quoted && ch === "\r" && text[i + 1] === "\n") {
      row.push(value);
      rows.push(row);
      row = [];
      value = "";
      i++;
    } else value += ch;
  }
  const [header = [], ...data] = rows;
  return data.map((cells) =>
    Object.fromEntries(header.map((name, i) => [name, cells[i]])),
  );
}
const accountInput = {
  nickname: "Conta Sintética A",
  institutionId: "bb",
  type: "checking",
  currency: "BRL",
  favorite: false,
};
async function setup() {
  const workspace = new SyntheticWorkspace();
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => "2026-11-01T12:00:00.000Z",
  });
  const a = workspace.start().token,
    b = workspace.start().token;
  const first = await accounts.create(a, accountInput);
  const second = await accounts.create(a, {
    ...accountInput,
    nickname: "Conta Sintética B",
    institutionId: "itau",
  });
  const foreign = await accounts.create(b, {
    ...accountInput,
    nickname: "Conta Outro Tenant",
  });
  const input: EntryDetails = {
    kind: "expense",
    amount: "10.20",
    currency: "BRL",
    accountId: first.id,
    destinationAccountId: null,
    date: "2026-10-31",
    destinationDate: null,
    description: "Mercado Sintético Original",
    payee: "Comércio Exemplo",
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
  };
  const create = (
    change: Partial<EntryDetails> = {},
    token = a,
    requestId = randomUUID(),
  ) => ledger.create(token, { requestId, details: { ...input, ...change } });
  return {
    workspace,
    accounts,
    ledger,
    a,
    b,
    first,
    second,
    foreign,
    input,
    create,
  };
}
describe("RF-02 decimal domain and RF-03 linked legs", () => {
  it("calculates independently known totals, negative results and no binary drift", async () => {
    const { create, ledger, a } = await setup();
    await create({ kind: "income", amount: "0.1" });
    await create({ kind: "income", amount: "0.20" });
    await create({ amount: "0.40" });
    expect((await ledger.query(a)).totals).toEqual({
      income: "0.30",
      expense: "0.40",
      result: "-0.10",
      transferIn: "0.00",
      transferOut: "0.00",
      cardPayment: "0.00",
      cashMovement: "-0.10",
    });
  });
  it("preserves large integer and cent values in both locales", () => {
    expect(formatMoney("999999999999999.99", "en")).toBe(
      "R$999,999,999,999,999.99",
    );
    expect(formatMoney("-1234.56", "pt-BR").replace(/\s/g, " ")).toBe(
      "\u2212R$ 1.234,56",
    );
    expect(summarize([])).toBeNull();
  });
  it("preserves transfer totals against an independent integer-cent oracle", async () => {
    const { input, second } = await setup();
    for (const cents of [
      1n,
      10n,
      101n,
      10001n,
      12345678901234n,
      99999999999999n,
    ]) {
      const amount = `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
      const pair = legs({
        ...input,
        amount,
        kind: "transfer",
        destinationAccountId: second.id,
        destinationDate: "2026-11-01",
      });
      expect(pair.map((p) => p.amount)).toEqual([`-${amount}`, amount]);
      expect(new Money(pair[0]!.amount).plus(pair[1]!.amount).toFixed(2)).toBe(
        "0.00",
      );
    }
  });
  it("sums many exact amounts against a separate BigInt oracle", async () => {
    const { create, ledger, a } = await setup();
    let cents = 0n;
    for (let n = 1; n <= 70; n++) {
      const value = BigInt((n * 173) % 100000);
      cents += value;
      await create({
        kind: "income",
        amount: `${value / 100n}.${String(value % 100n).padStart(2, "0")}`,
      });
    }
    expect((await ledger.query(a)).totals?.income).toBe(
      `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`,
    );
  });
});
describe("RF-01/02/03 authorized use cases and synthetic adapter contract", () => {
  it("separates individual and consolidated transfers, including different dates and external boundaries", async () => {
    const { create, ledger, a, first, second } = await setup();
    const transfer = await create({
      kind: "transfer",
      amount: "100",
      destinationAccountId: second.id,
      destinationDate: "2026-11-01",
    });
    const all = await ledger.query(a);
    expect(all.entries).toHaveLength(1);
    expect(all.evidence).toHaveLength(2);
    expect(all.totals).toEqual({
      income: "0.00",
      expense: "0.00",
      result: "0.00",
      transferIn: "100.00",
      transferOut: "100.00",
      cardPayment: "0.00",
      cashMovement: "0.00",
    });
    expect(all.transferBoundary).toBe(0);
    expect(all.breakdown.income).toEqual([]);
    expect(all.breakdown.result).toEqual([]);
    expect(all.breakdown.transferIn.map((l) => l.amount)).toEqual(["100.00"]);
    expect(all.breakdown.transferOut.map((l) => l.amount)).toEqual(["-100.00"]);
    const source = await ledger.query(a, { accountId: first.id });
    expect(source.totals?.cashMovement).toBe("-100.00");
    expect(source.transferBoundary).toBe(1);
    const destination = await ledger.query(a, {
      accountId: second.id,
      from: "2026-11-01",
      to: "2026-11-01",
    });
    expect(destination.totals?.cashMovement).toBe("100.00");
    expect(destination.entries[0]?.id).toBe(transfer.id);
    const dateBoundary = await ledger.query(a, { to: "2026-10-31" });
    expect(dateBoundary.evidence).toHaveLength(1);
    expect(dateBoundary.transferBoundary).toBe(1);
    expect(
      (await ledger.query(a, { institutionId: "itau" })).totals?.transferIn,
    ).toBe("100.00");
  });
  it("updates both legs atomically; stale writes cannot change either leg", async () => {
    const { create, ledger, input, a, second } = await setup();
    const details = {
      ...input,
      kind: "transfer" as const,
      destinationAccountId: second.id,
      destinationDate: "2026-11-01",
    };
    const entry = await create(details);
    const revised = await ledger.update(a, entry.id, {
      version: 1,
      details: { ...details, amount: "25.00" },
    });
    await expect(
      ledger.update(a, entry.id, {
        version: 1,
        details: { ...details, amount: "99" },
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect((await ledger.query(a)).evidence.map((l) => l.amount)).toEqual([
      "-25.00",
      "25.00",
    ]);
    expect((await ledger.get(a, entry.id)).history).toHaveLength(2);
    expect(revised.origin.original.amount).toBe("10.20");
  });
  it("isolates lists, filters, aggregates, histories and writes with valid foreign IDs", async () => {
    const { ledger, create, a, b, foreign, input } = await setup();
    const local = await create();
    const other = await create(
      {
        accountId: foreign.id,
        amount: "77.77",
        description: "Outro tenant sintético",
      },
      b,
    );
    expect((await ledger.query(a)).entries.map((e) => e.id)).toEqual([
      local.id,
    ]);
    expect((await ledger.query(b)).totals?.expense).toBe("77.77");
    expect((await ledger.query(a, { q: "Outro tenant" })).totals).toBeNull();
    await expect(ledger.get(b, local.id)).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      ledger.update(b, local.id, {
        version: 1,
        details: { ...input, accountId: foreign.id },
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(create({ accountId: foreign.id })).rejects.toMatchObject({
      code: "notFound",
    });
    await expect(
      create({
        kind: "transfer",
        destinationAccountId: foreign.id,
        destinationDate: input.date,
      }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      ledger.query(a, { accountId: foreign.id }),
    ).rejects.toMatchObject({ code: "notFound" });
    expect(await ledger.get(b, other.id)).not.toHaveProperty("tenantId");
    expect((await ledger.query(a)).totals?.expense).toBe("10.20");
  });
  it("undoes a removal once, for the tenant that removed it and with the version it removed", async () => {
    const { ledger, create, a, b } = await setup();
    const entry = await create();
    const code = (value: string) => ({ code: value });
    await ledger.remove(a, entry.id, { version: 1 });
    // The other tenant learns nothing and changes nothing.
    await expect(
      ledger.restore(b, entry.id, { version: 1 }),
    ).rejects.toMatchObject(code("notFound"));
    await expect(
      ledger.restore(a, entry.id, { version: 2 }),
    ).rejects.toMatchObject(code("conflict"));
    for (const body of [{}, { version: 0 }, { version: 1, tenantId: "x" }])
      await expect(ledger.restore(a, entry.id, body)).rejects.toMatchObject(
        code("invalid"),
      );
    await expect(
      ledger.restore(undefined, entry.id, { version: 1 }),
    ).rejects.toMatchObject(code("unauthenticated"));
    const [first, again] = await Promise.all([
      ledger.restore(a, entry.id, { version: 1 }),
      ledger.restore(a, entry.id, { version: 1 }),
    ]);
    expect(first).toEqual({ ...entry, version: 3 });
    expect(again).toEqual(first);
    expect((await ledger.query(a)).entries).toHaveLength(1);
    expect((await ledger.query(b)).entries).toEqual([]);
    // Removed again, it can be undone again, and the first request is now a stale one.
    await ledger.remove(a, entry.id, { version: 3 });
    await expect(
      ledger.restore(a, entry.id, { version: 1 }),
    ).rejects.toMatchObject(code("conflict"));
    expect((await ledger.restore(a, entry.id, { version: 3 })).version).toBe(5);
  });
  it("requires valid sessions and capabilities for every operation", async () => {
    const { workspace, ledger, input, a } = await setup();
    for (const token of [undefined, "forged"]) {
      for (const operation of [
        ledger.query(token),
        ledger.labels(token),
        ledger.get(token, "unknown"),
        ledger.create(token, { requestId: randomUUID(), details: input }),
        ledger.update(token, "unknown", {}),
        ledger.exportCsv(token),
        ledger.saveLabel(token, {
          name: "Exemplo",
          type: "tag",
          parentId: null,
        }),
      ])
        await expect(operation).rejects.toMatchObject({
          code: "unauthenticated",
        });
    }
    const denied: IdentityAccess = {
      authorize: async (token, capability) => {
        if (capability === "ledger:write")
          throw new ApplicationFailure("forbidden");
        return workspace.authorize(token, capability);
      },
    };
    const readOnly = new Ledger(denied, workspace, workspace, {
      id: randomUUID,
      now: () => "2026-11-01",
    });
    expect((await readOnly.query(a)).entries).toEqual([]);
    await expect(
      readOnly.create(a, { requestId: randomUUID(), details: input }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      readOnly.saveLabel(a, {
        name: "Tag Exemplo",
        type: "tag",
        parentId: null,
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(readOnly.update(a, "unknown", {})).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(
      readOnly.restore(a, randomUUID(), { version: 1 }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
  it("adapter rejects forged/copied, cross-capability, expired and revoked contexts", async () => {
    let time = 0;
    const workspace = new SyntheticWorkspace(() => time);
    const token = workspace.start().token;
    const read = await workspace.authorize(token, "ledger:read"),
      write = await workspace.authorize(token, "ledger:write"),
      account = await workspace.authorize(token, "accounts:write");
    for (const ctx of [{ ...read }, account])
      await expect(workspace.readLedger(ctx)).rejects.toMatchObject({
        code: "forbidden",
      });
    await expect(
      workspace.changeLedger(read, (s) => s.entries.length),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(
      workspace.create(write, accountInput as never),
    ).rejects.toMatchObject({ code: "forbidden" });
    time = 7200000;
    await expect(workspace.readLedger(read)).rejects.toMatchObject({
      code: "unauthenticated",
    });
    const fresh = workspace.start().token;
    const grant = await workspace.authorize(fresh, "ledger:write");
    workspace.end(fresh);
    await expect(
      workspace.changeLedger(grant, () => null),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
  it("adapter publishes all or nothing and returns defensive snapshots", async () => {
    const { workspace, a } = await setup();
    const context = await workspace.authorize(a, "ledger:write");
    await expect(
      workspace.changeLedger(context, (s) => {
        s.labels.push({
          id: "discard",
          name: "Descartar",
          type: "tag",
          icon: "tag",
          parentId: null,
          version: 1,
        });
        throw new ApplicationFailure("invalid");
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect((await workspace.readLedger(context)).labels).toEqual([]);
    const snapshot = await workspace.readLedger(context);
    snapshot.labels.push({
      id: "copy",
      name: "Cópia",
      type: "tag",
      icon: "tag",
      parentId: null,
      version: 1,
    });
    expect((await workspace.readLedger(context)).labels).toEqual([]);
  });
  it("retry and concurrent duplicate submissions create one entry and preserve later corrections", async () => {
    const { ledger, a, input } = await setup();
    const requestId = randomUUID();
    const payload = { requestId, details: input };
    const [first, second] = await Promise.all([
      ledger.create(a, payload),
      ledger.create(a, payload),
    ]);
    expect(first.id).toBe(second.id);
    expect((await ledger.query(a)).entries).toHaveLength(1);
    await ledger.update(a, first.id, {
      version: 1,
      details: { ...input, description: "Correção sintética", amount: "11.11" },
    });
    const retried = await ledger.create(a, payload);
    expect(retried.description).toBe("Correção sintética");
    expect(retried.amount).toBe("11.11");
    expect(retried.origin.original.description).toBe(
      "Mercado Sintético Original",
    );
    await expect(
      ledger.create(a, { requestId, details: { ...input, amount: "20" } }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(
      (await ledger.get(a, first.id)).history.map((h) => h.details.amount),
    ).toEqual(["10.20", "11.11"]);
  });
  it("preserves history and account movements when archiving and restoring", async () => {
    const { accounts, ledger, create, a, first } = await setup();
    const entry = await create();
    const archived = await accounts.archive(a, first.id, 1, true);
    expect(
      (await ledger.query(a, { accountId: first.id })).entries[0]?.id,
    ).toBe(entry.id);
    await accounts.archive(a, first.id, archived.version, false);
    expect((await ledger.get(a, entry.id)).origin.original.accountId).toBe(
      first.id,
    );
  });
});
describe("RF-02 validation, dates and organization", () => {
  it.each([
    "0",
    "-1",
    "0.001",
    "1.999",
    "1e3",
    "Infinity",
    "NaN",
    "abc",
    "",
    "01.00",
    "1000000000000",
    "1,00",
    " 1.00 ",
  ])(
    "rejects invalid/unapproved input amount %s without rounding or writing",
    async (amount) => {
      const { create, ledger, a } = await setup();
      await expect(create({ amount })).rejects.toMatchObject({
        code: "invalid",
      });
      expect((await ledger.query(a)).entries).toEqual([]);
    },
  );
  it.each([
    "2026-02-29",
    "2026-04-31",
    "2026-13-01",
    "2026-1-01",
    "1899-12-31",
    "garbage",
  ])("rejects invalid date %s", async (date) => {
    const { create } = await setup();
    await expect(create({ date })).rejects.toMatchObject({ code: "invalid" });
  });
  it("accepts valid leap day and limits, excludes pending and avoids invented zeros", async () => {
    const { create, ledger, a } = await setup();
    expect((await ledger.query(a)).totals).toBeNull();
    await create({
      date: "2024-02-29",
      amount: "999999999999.99",
      status: "pending",
    });
    const pending = await ledger.query(a);
    expect(pending.totals).toBeNull();
    expect(pending.pending).toHaveLength(1);
    const entry = pending.entries[0]!;
    await expect(
      ledger.update(a, entry.id, {
        version: entry.version,
        details: { ...entry.origin.original, tenantId: "forged" },
      }),
    ).rejects.toMatchObject({ code: "invalid" });
    await ledger.update(a, entry.id, {
      version: entry.version,
      details: { ...entry.origin.original, status: "posted" },
    });
    expect((await ledger.query(a)).totals?.expense).toBe("999999999999.99");
  });
  it("rejects extra scope, unsupported currencies/natures and invalid relationships", async () => {
    const { create, input, first } = await setup();
    for (const change of [
      { tenantId: "other" },
      { currency: "USD" },
      { kind: "refund" },
      { kind: "adjustment" },
      { description: " " },
      { description: "a\u0000" },
      {
        kind: "transfer",
        destinationAccountId: first.id,
        destinationDate: input.date,
      },
      { destinationAccountId: first.id },
      { categoryId: "missing" },
      { tagIds: ["missing"] },
    ]) {
      await expect(
        create(change as Partial<EntryDetails>),
      ).rejects.toMatchObject({
        code:
          ["missing"].includes(String(change.categoryId)) || "tagIds" in change
            ? "notFound"
            : "invalid",
      });
    }
  });
  it("renames and reparents categories without changing original/corrected entry references", async () => {
    const { ledger, create, a, b } = await setup();
    const parent = await ledger.saveLabel(a, {
      name: "Casa Exemplo",
      type: "category",
      parentId: null,
    });
    const child = await ledger.saveLabel(a, {
      name: "Mercado Exemplo",
      type: "category",
      parentId: parent.id,
    });
    const tag = await ledger.saveLabel(a, {
      name: "Viagem Exemplo",
      type: "tag",
      parentId: null,
    });
    const entry = await create({ categoryId: child.id, tagIds: [tag.id] });
    await ledger.saveLabel(
      a,
      { name: "Alimentação Exemplo", type: "category", parentId: null },
      child.id,
      1,
    );
    expect(
      (await ledger.query(a, { categoryId: child.id, tagId: tag.id }))
        .entries[0]?.id,
    ).toBe(entry.id);
    expect((await ledger.get(a, entry.id)).origin.original.categoryId).toBe(
      child.id,
    );
    expect(await ledger.labels(b)).toEqual([]);
    await expect(
      ledger.saveLabel(
        b,
        { name: "Intrusão", type: "category", parentId: null },
        child.id,
        2,
      ),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      ledger.saveLabel(b, {
        name: "Filha",
        type: "category",
        parentId: parent.id,
      }),
    ).rejects.toMatchObject({ code: "notFound" });
  });
  it("rejects category cycles, stale versions, type changes, duplicate names and foreign labels", async () => {
    const { ledger, create, a, b, foreign } = await setup();
    const p = await ledger.saveLabel(a, {
      name: "Categoria Exemplo",
      type: "category",
      parentId: null,
    });
    const c = await ledger.saveLabel(a, {
      name: "Subcategoria",
      type: "category",
      parentId: p.id,
    });
    await expect(
      ledger.saveLabel(
        a,
        { name: p.name, type: "category", parentId: c.id },
        p.id,
        1,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await expect(
      ledger.saveLabel(a, {
        name: "categoria exemplo",
        type: "category",
        parentId: null,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      ledger.saveLabel(
        a,
        { name: "Tag", type: "tag", parentId: null },
        p.id,
        1,
      ),
    ).rejects.toMatchObject({ code: "invalid" });
    await ledger.saveLabel(
      a,
      { name: "Renomeada", type: "category", parentId: null },
      p.id,
      1,
    );
    await expect(
      ledger.saveLabel(
        a,
        { name: "Antiga", type: "category", parentId: null },
        p.id,
        1,
      ),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      create({ accountId: foreign.id, categoryId: c.id }, b),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(ledger.query(b, { categoryId: c.id })).rejects.toMatchObject({
      code: "notFound",
    });
    expect((await ledger.labels(a)).find((l) => l.id === p.id)?.name).toBe(
      "Renomeada",
    );
  });
  it("combines text, source, date, account, institution, amount, nature, category, tag and status filters", async () => {
    const { ledger, create, a, first, second } = await setup();
    const category = await ledger.saveLabel(a, {
      name: "Casa Exemplo",
      type: "category",
      parentId: null,
    });
    const tag = await ledger.saveLabel(a, {
      name: "Viagem Exemplo",
      type: "tag",
      parentId: null,
    });
    const entry = await create({
      categoryId: category.id,
      tagIds: [tag.id],
      notes: "Nota Sintética",
    });
    await create({ accountId: second.id, amount: "100.00", kind: "income" });
    await create({ status: "pending" });
    const result = await ledger.query(a, {
      q: "NOTA SINTÉTICA",
      from: "2026-10-31",
      to: "2026-10-31",
      accountId: first.id,
      institutionId: "bb",
      min: "10.2",
      max: "10.20",
      kind: "expense",
      status: "posted",
      categoryId: category.id,
      tagId: tag.id,
      origin: "manual",
    });
    expect(result.entries.map((e) => e.id)).toEqual([entry.id]);
    expect(result.totals?.expense).toBe("10.20");
    expect(result.pending).toEqual([]);
    for (const filter of [
      { from: "2026-11-01", to: "2026-10-01" },
      { min: "20", max: "10" },
      { min: "abc", max: "10" },
      { origin: "pluggy" },
      { tenantId: "other" },
    ])
      await expect(ledger.query(a, filter)).rejects.toMatchObject({
        code: "invalid",
      });
  });
  it("uncategorized view excludes own transfers, and includes posted and pending income/expenses", async () => {
    const { ledger, create, a, second } = await setup();
    const expense = await create();
    const income = await create({ kind: "income", status: "pending" });
    await create({
      kind: "transfer",
      destinationAccountId: second.id,
      destinationDate: "2026-11-01",
    });
    const view = await ledger.query(a, { categoryId: "uncategorized" });
    expect(view.entries.map((entry) => entry.id).sort()).toEqual(
      [expense.id, income.id].sort(),
    );
    expect(view.totals?.expense).toBe("10.20");
    expect(view.pending).toHaveLength(1);
    expect(view.transferBoundary).toBe(0);
  });
  it("exports exactly the selected movement legs with original decimal signs and pending status", async () => {
    const { ledger, create, a, b, first, second, foreign } = await setup();
    const expense = await create({
      amount: "0.10",
      description: 'Mercado, "Sintético"',
    });
    await create({ amount: "0.20", status: "pending" });
    const transfer = await create({
      kind: "transfer",
      amount: "999999999999.99",
      destinationAccountId: second.id,
      destinationDate: "2026-11-01",
    });
    await create(
      { accountId: foreign.id, description: "Segredo Sintético Outro Tenant" },
      b,
    );
    const csv = await ledger.exportCsv(a);
    const all = csvRows(csv);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(all).toHaveLength(4);
    expect(all.find((row) => row.entry_id === expense.id)).toMatchObject({
      description: 'Mercado, "Sintético"',
      signed_amount: "-0.10",
      status: "posted",
      coverage: "partial-synthetic",
      generated_at: "2026-11-01T12:00:00.000Z",
    });
    expect(
      all
        .filter((row) => row.entry_id === transfer.id)
        .map((row) => row.signed_amount),
    ).toEqual(["-999999999999.99", "999999999999.99"]);
    expect(all.find((row) => row.status === "pending")?.signed_amount).toBe(
      "-0.20",
    );
    expect(csv).not.toContain("Segredo Sintético Outro Tenant");
    expect(csv).not.toContain("tenantId");
    const source = csvRows(
      await ledger.exportCsv(a, {
        accountId: first.id,
        from: "2026-10-31",
        to: "2026-10-31",
      }),
    );
    expect(source).toHaveLength(3);
    expect(
      source.every(
        (row) =>
          row.account_id === first.id && row.movement_date === "2026-10-31",
      ),
    ).toBe(true);
    expect(source[0]?.filters_json).toBe(
      JSON.stringify({
        from: "2026-10-31",
        to: "2026-10-31",
        accountId: first.id,
      }),
    );
    expect(
      csvRows(await ledger.exportCsv(a, { from: "2026-11-01" })),
    ).toMatchObject([
      {
        entry_id: transfer.id,
        account_id: second.id,
        signed_amount: "999999999999.99",
      },
    ]);
    expect(
      csvRows(await ledger.exportCsv(a, { q: "Sem Correspondência" })),
    ).toEqual([]);
    await expect(
      ledger.exportCsv(b, { accountId: first.id }),
    ).rejects.toMatchObject({ code: "notFound" });
    await expect(
      ledger.exportCsv(a, { from: "2026-11-01", to: "2026-10-31" }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
  it("neutralizes formula prefixes across exported free text without changing numeric amounts", async () => {
    const { ledger, create, accounts, a, first } = await setup();
    await accounts.update(a, first.id, first.version, {
      ...accountInput,
      nickname: "  =Sintético()",
    });
    const category = await ledger.saveLabel(a, {
      name: "+Categoria Sintética",
      type: "category",
      parentId: null,
    });
    await create({
      description: '=HYPERLINK("https://example.invalid")',
      payee: "+Comércio Sintético",
      notes: "@Nota Sintética",
      categoryId: category.id,
    });
    await create({ description: "-Sintético", notes: "   =Exemplo()" });
    const rows = csvRows(await ledger.exportCsv(a));
    expect(
      rows.find((row) => row.payee === "'+Comércio Sintético"),
    ).toMatchObject({
      description: '\'=HYPERLINK("https://example.invalid")',
      notes: "'@Nota Sintética",
      category: "'+Categoria Sintética",
      signed_amount: "-10.20",
      account_name: "'=Sintético()",
    });
    expect(rows.find((row) => row.description === "'-Sintético")?.notes).toBe(
      "'=Exemplo()",
    );
  });
});

describe("card payments apart from own transfers", () => {
  it("keeps an invoice payment out of transfers, consumption and the boundary notice", () => {
    const entry = {
      id: "e1",
      kind: "expense",
      amount: "3636.76",
      currency: "BRL",
      accountId: "a1",
      date: "2026-12-08",
      status: "posted",
      cardPayment: { cardId: "c1", cycle: "2026-11" },
    } as never;
    const { known } = evidenceOf(entry, () => true, []);
    expect(summarize(known)).toEqual({
      income: "0.00",
      expense: "0.00",
      result: "0.00",
      transferIn: "0.00",
      transferOut: "0.00",
      cardPayment: "3636.76",
      cashMovement: "-3636.76",
    });
    expect(transferBoundaryOf(known)).toBe(0);
  });
});
