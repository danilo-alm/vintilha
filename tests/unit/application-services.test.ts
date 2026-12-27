import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import {
  Attachments,
  type ObjectCipher,
  type ObjectStorage,
} from "@/modules/attachments/application/attachments";
import { attachmentLimit } from "@/modules/attachments/contracts/files";
import {
  ApiTokens,
  type ApiToken,
  type TokensRepository,
} from "@/modules/api-tokens/application/tokens";
import { Review } from "@/modules/review/application/review";
import { Imports } from "@/modules/imports/application/imports";
import {
  Notifications,
  type NotificationsState,
} from "@/modules/notifications/application/notifications";
import { defaultPreferences } from "@/modules/notifications/domain/notifications";
import { Overview } from "@/modules/overview/application/overview";
import { FullExport } from "@/modules/portability/full-export";
import { linesFromCsvRows } from "@/modules/investments/domain/operations-import";
import { todayInBrazil } from "@/lib/brazil-date";
import type { Asset } from "@/modules/investments/domain/portfolio";
import type { Operation } from "@/modules/investments/domain/performance";

const now = "2026-11-01T12:00:00.000Z";
const runtime = { id: randomUUID, now: () => now };
async function workspace() {
  const access = new SyntheticWorkspace();
  const accounts = new Accounts(access, access);
  const ledger = new Ledger(access, access, access, runtime);
  const session = access.start().token;
  const account = await accounts.create(session, {
    nickname: "Conta Sintética",
    institutionId: "bb",
    type: "checking",
    currency: "BRL",
    favorite: false,
  });
  const entry = (extra: object = {}) =>
    ledger.create(session, {
      requestId: randomUUID(),
      details: {
        kind: "expense",
        amount: "100.00",
        currency: "BRL",
        accountId: account.id,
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
      },
    });
  return { access, accounts, ledger, session, account, entry };
}
const code = (value: string) => expect.objectContaining({ code: value });

describe("attachments", () => {
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2]);
  const file = (extra = {}) => ({
    name: "recibo.pdf",
    type: "application/pdf",
    bytes: pdf,
    ...extra,
  });
  let storage: ObjectStorage & { objects: Map<string, Uint8Array> };
  const cipher: ObjectCipher = {
    seal: vi.fn(
      async (_, __, plain) => new Uint8Array([0xee, ...plain]),
    ) as ObjectCipher["seal"],
    open: vi.fn(async (_, __, sealed) =>
      sealed.slice(1),
    ) as ObjectCipher["open"],
  };
  async function setup(available = true) {
    const context = await workspace();
    const { id: entryId } = await context.entry();
    const attachments = new Attachments(
      context.access,
      context.access,
      available ? storage : null,
      cipher,
      runtime,
    );
    return { ...context, attachments, entryId };
  }
  beforeEach(() => {
    const objects = new Map<string, Uint8Array>();
    storage = {
      objects,
      put: vi.fn(async (key: string, body: Uint8Array) => {
        objects.set(key, body);
      }),
      get: vi.fn(async (key: string) => objects.get(key)!),
      delete: vi.fn(async (key: string) => {
        objects.delete(key);
      }),
    };
  });
  it("stores only the sealed file, under a key the application builds", async () => {
    const { attachments, session, entryId } = await setup();
    const stored = await attachments.upload(session, entryId, file());
    const [key, body] = [...storage.objects][0]!;
    expect(key).toMatch(/^tenants\/[0-9a-f-]+\/attachments\/[0-9a-f-]+$/u);
    expect(key).toBe(stored.objectKey);
    expect(key).not.toContain("recibo");
    expect(body[0]).toBe(0xee);
    expect(storage.put).toHaveBeenCalledWith(
      key,
      body,
      "application/octet-stream",
    );
  });
  it("opens the file again on download", async () => {
    const { attachments, session, entryId } = await setup();
    const { id } = await attachments.upload(session, entryId, file());
    const { bytes, attachment } = await attachments.download(session, id);
    expect([...bytes]).toEqual([...pdf]);
    expect(attachment.fileName).toBe("recibo.pdf");
  });
  it.each([
    ["an unlisted type", { type: "text/html" }],
    ["a type the bytes contradict", { type: "image/png" }],
    ["an empty file", { bytes: new Uint8Array() }],
    ["a blank name", { name: "   " }],
    ["a name with control characters", { name: "a\u0000b.pdf" }],
    [
      "a file above the limit",
      { bytes: new Uint8Array(attachmentLimit + 1).fill(0x25) },
    ],
  ])("refuses %s before storing anything", async (_, extra) => {
    const { attachments, session, entryId } = await setup();
    await expect(
      attachments.upload(session, entryId, file(extra)),
    ).rejects.toEqual(code("invalid"));
    expect(storage.put).not.toHaveBeenCalled();
  });
  it("cannot attach to an entry that is not in this space", async () => {
    const { attachments, session } = await setup();
    await expect(
      attachments.upload(session, randomUUID(), file()),
    ).rejects.toEqual(code("notFound"));
    expect(storage.put).not.toHaveBeenCalled();
  });
  it("limits each entry to 20 files", async () => {
    const { attachments, session, entryId } = await setup();
    for (let index = 0; index < 20; index++)
      await attachments.upload(session, entryId, file());
    await expect(attachments.upload(session, entryId, file())).rejects.toEqual(
      code("capacity"),
    );
  });
  it("keeps another tenant out of both download and removal", async () => {
    const { attachments, session, entryId, access } = await setup();
    const { id } = await attachments.upload(session, entryId, file());
    const other = access.start().token;
    await expect(attachments.download(other, id)).rejects.toEqual(
      code("notFound"),
    );
    await expect(attachments.remove(other, id)).rejects.toEqual(
      code("notFound"),
    );
    expect(storage.objects.size).toBe(1);
  });
  it("still removes the record when cleaning the object fails", async () => {
    const { attachments, session, entryId } = await setup();
    const { id } = await attachments.upload(session, entryId, file());
    vi.mocked(storage.delete).mockRejectedValueOnce(new Error("storage down"));
    await expect(attachments.remove(session, id)).resolves.toEqual({ id });
    await expect(attachments.list(session, entryId)).resolves.toEqual([]);
  });
  it("says the service is unavailable without object storage", async () => {
    const { attachments, session, entryId } = await setup(false);
    await expect(attachments.upload(session, entryId, file())).rejects.toEqual(
      code("serviceUnavailable"),
    );
    await expect(attachments.download(session, "x")).rejects.toEqual(
      code("serviceUnavailable"),
    );
  });
});

describe("API tokens", () => {
  function setup() {
    const access = new SyntheticWorkspace();
    const state = { tokens: [] as ApiToken[] };
    const repository: TokensRepository = {
      read: async () => structuredClone(state),
      change: async (_, change) => change(state),
    };
    const tokens = new ApiTokens(
      access,
      repository,
      {
        issue: (tenant, id) => ({
          token: `secret-${tenant}-${id}`,
          hash: "hash-only",
        }),
      },
      runtime,
    );
    return { tokens, session: access.start().token, state };
  }
  const input = {
    name: "Planilha",
    scopes: ["accounts", "accounts", "ledger"],
    expiresAt: null,
  };
  it("returns the secret once and keeps only its hash", async () => {
    const { tokens, session, state } = setup();
    const { token, record } = await tokens.create(session, input);
    expect(token).toMatch(/^secret-/u);
    expect(JSON.stringify(record)).not.toContain("hash-only");
    expect(JSON.stringify(state.tokens)).not.toContain(token);
    expect(state.tokens[0]!.hash).toBe("hash-only");
    expect(record.scopes).toEqual(["accounts", "ledger"]);
  });
  it("never lists the hash", async () => {
    const { tokens, session } = setup();
    await tokens.create(session, input);
    const [listed] = await tokens.list(session);
    expect(listed).not.toHaveProperty("hash");
  });
  it.each([
    ["no scope", { ...input, scopes: [] }],
    ["a scope that grants writing", { ...input, scopes: ["ledger:write"] }],
    ["a blank name", { ...input, name: "  " }],
    ["a bad expiry", { ...input, expiresAt: "tomorrow" }],
    ["an extra field", { ...input, admin: true }],
  ])("refuses %s", async (_, body) => {
    const { tokens, session } = setup();
    await expect(tokens.create(session, body)).rejects.toEqual(code("invalid"));
  });
  it("caps active tokens, but a revoked one frees its place", async () => {
    const { tokens, session } = setup();
    let last = "";
    for (let index = 0; index < 20; index++)
      last = (await tokens.create(session, input)).record.id;
    await expect(tokens.create(session, input)).rejects.toEqual(
      code("capacity"),
    );
    await tokens.revoke(session, last);
    await expect(tokens.create(session, input)).resolves.toBeDefined();
  });
  it("keeps the first revocation date when revoked twice", async () => {
    const { tokens, session, state } = setup();
    const { record } = await tokens.create(session, input);
    await tokens.revoke(session, record.id);
    state.tokens[0]!.revokedAt = "2020-01-01T00:00:00.000Z";
    const again = await tokens.revoke(session, record.id);
    expect(again.revokedAt).toBe("2020-01-01T00:00:00.000Z");
  });
  it("cannot revoke an unknown token", async () => {
    const { tokens, session } = setup();
    await expect(tokens.revoke(session, randomUUID())).rejects.toEqual(
      code("notFound"),
    );
  });
});

describe("review queue", () => {
  const quiet = {
    balances: { summaries: async () => [] },
    imports: { incomplete: async () => [] },
    planning: { suggestions: async () => [] },
  };
  type Parts = Partial<typeof quiet> & Record<string, unknown>;
  async function setup(parts: Parts = {}) {
    const context = await workspace();
    const { balances, imports, planning } = { ...quiet, ...parts };
    const review = new Review(
      context.access,
      context.access,
      balances as never,
      imports as never,
      planning as never,
      runtime,
    );
    return { ...context, review };
  }
  it("asks to categorize income and expense, not transfers", async () => {
    const { review, session, entry } = await setup();
    const uncategorized = await entry();
    const items = await review.items(session);
    expect(items.map((item) => item.key)).toEqual([
      `uncategorized:${uncategorized.id}`,
    ]);
  });
  it("does not turn an import into one question per line", async () => {
    const { review, session, ledger, account } = await setup();
    await ledger.importConnected(session, [
      {
        requestId: randomUUID(),
        externalId: "synthetic-line",
        connectionId: "synthetic",
        resourceId: "accounts:synthetic",
        institutionId: "synthetic",
        consultedAt: "2026-11-01T12:00:00.000Z",
        details: {
          kind: "expense",
          amount: "10.00",
          currency: "BRL",
          accountId: account.id,
          destinationAccountId: null,
          date: "2026-11-01",
          destinationDate: null,
          description: "Pix sintético",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
        },
      },
    ]);
    expect(await review.items(session)).toEqual([]);
  });
  it("does not expose fields beyond what the decision needs", async () => {
    const { review, session, entry } = await setup();
    await entry({ notes: "anotação privada" });
    const [item] = await review.items(session);
    expect(JSON.stringify(item)).not.toContain("anotação privada");
  });
  it("gathers balance differences, imports and suggestions in one queue", async () => {
    const { review, session } = await setup({
      balances: {
        summaries: async () =>
          [
            {
              accountId: "a",
              statement: { date: "2026-10-31", difference: "-12.50" },
              movementsBeforeReference: 0,
            },
            {
              accountId: "b",
              statement: { date: "2026-10-31", difference: "0.00" },
              movementsBeforeReference: 0,
            },
            {
              accountId: "c",
              statement: null,
              reference: { date: "2026-10-01" },
              movementsBeforeReference: 3,
            },
          ] as never,
      },
      imports: {
        incomplete: async () =>
          [{ id: "i", fileName: "extrato.csv", rejected: 2 }] as never,
      },
      planning: {
        suggestions: async () =>
          [
            {
              key: "s",
              signature: "x",
              name: "Aluguel",
              amount: "1",
              count: 3,
            },
          ] as never,
      },
    });
    const counts = await review.counts(session);
    expect(counts.total).toBe(4);
    expect(counts.byType["balance-difference"]).toBe(2);
    expect(counts.byType["import-incomplete"]).toBe(1);
    expect(counts.byType["recurrence-suggestion"]).toBe(1);
  });
  it("reopens a dismissed hypothesis when its data changes", async () => {
    const summary = {
      accountId: "a",
      statement: { date: "2026-10-31", difference: "-12.50" },
      movementsBeforeReference: 0,
    };
    const { review, session } = await setup({
      balances: { summaries: async () => [summary] as never },
    });
    const [item] = await review.items(session);
    await review.dismiss(session, {
      key: item!.key,
      signature: item!.signature,
    });
    expect(await review.items(session)).toEqual([]);
    summary.statement.difference = "-13.00";
    expect(await review.items(session)).toHaveLength(1);
  });
  it("updates a dismissal rather than stacking them", async () => {
    const { review, session, access } = await setup();
    await review.dismiss(session, { key: "k", signature: "1" });
    await review.dismiss(session, { key: "k", signature: "2" });
    const context = await access.authorize(session, "ledger:read");
    const { dismissals } = await access.readLedger(context);
    expect(dismissals.map((item) => item.signature)).toEqual(["2"]);
  });
  it("validates a dismissal", async () => {
    const { review, session } = await setup();
    await expect(
      review.dismiss(session, { key: "", signature: "" }),
    ).rejects.toEqual(code("invalid"));
  });
  it("does not mix tenants", async () => {
    const { review, session, entry, access } = await setup();
    await entry();
    expect(await review.items(session)).toHaveLength(1);
    expect(await review.items(access.start().token)).toEqual([]);
  });
});

describe("imports", () => {
  const csv = [
    "data;descricao;valor",
    "01/10/2026;Mercado;-100,00",
    "02/10/2026;Salário;2000,00",
    "data ruim;Inválida;10,00",
  ].join("\n");
  async function setup() {
    const context = await workspace();
    const imports = new Imports(
      context.access,
      context.access,
      { list: async () => [] } as never,
      context.access,
      {} as never,
      {
        importOperations: vi.fn(async () => ({
          rows: [],
          counts: { new: 0, duplicate: 0, rejected: 0 },
        })),
      } as never,
      runtime,
    );
    const source = {
      format: "csv",
      fileName: "extrato.csv",
      content: csv,
      target: { type: "account", id: context.account.id },
      options: {
        hasHeader: true,
        delimiter: ";",
        dateFormat: "dd/mm/yyyy",
        decimalSeparator: ",",
        mapping: { date: 0, description: 1, amount: 2 },
      },
    };
    return { ...context, imports, source };
  }
  const commit = (
    { imports, session }: Awaited<ReturnType<typeof setup>>,
    source: object,
    requestId: string = randomUUID(),
    decisions: object[] = [],
  ) => imports.commit(session, { ...source, requestId, decisions });
  it("publishes valid lines and keeps the rejected one for correction", async () => {
    const context = await setup();
    const batch = await commit(context, context.source);
    expect(batch.counts).toEqual({
      imported: 2,
      duplicate: 0,
      skipped: 0,
      rejected: 1,
    });
    const { entries } = await context.ledger.query(context.session, {});
    expect(entries.map((entry) => entry.amount).sort()).toEqual([
      "100.00",
      "2000.00",
    ]);
  });
  it("signs by the file: negative is expense, positive is income", async () => {
    const context = await setup();
    await commit(context, context.source);
    const { entries } = await context.ledger.query(context.session, {});
    const kind = (description: string) =>
      entries.find((entry) => entry.description === description)?.kind;
    expect(kind("Mercado")).toBe("expense");
    expect(kind("Salário")).toBe("income");
  });
  it("recognizes the same file on a second import", async () => {
    const context = await setup();
    await commit(context, context.source);
    const second = await commit(context, context.source);
    expect(second.counts.imported).toBe(0);
    expect(second.counts.duplicate).toBe(2);
    const { entries } = await context.ledger.query(context.session, {});
    expect(entries).toHaveLength(2);
  });
  it("treats a retry with the same request as the same import", async () => {
    const context = await setup();
    const requestId = randomUUID();
    const first = await commit(context, context.source, requestId);
    const retry = await commit(context, context.source, requestId);
    expect(retry.id).toBe(first.id);
    expect(retry.counts).toEqual(first.counts);
    const { entries } = await context.ledger.query(context.session, {});
    expect(entries).toHaveLength(2);
  });
  it("honours a line the user chose to skip", async () => {
    const context = await setup();
    const batch = await commit(context, context.source, randomUUID(), [
      { line: 2, action: "skip" },
    ]);
    expect(batch.counts.skipped).toBe(1);
    expect(batch.counts.imported).toBe(1);
  });
  it("keeps the original text when a user later edits the movement", async () => {
    const context = await setup();
    await commit(context, context.source);
    const { entries } = await context.ledger.query(context.session, {});
    const entry = entries.find((item) => item.description === "Mercado")!;
    expect(entry.origin).toMatchObject({ type: "import" });
  });
  it("does not duplicate a movement the user already edited", async () => {
    const context = await setup();
    await commit(context, context.source);
    const { entries } = await context.ledger.query(context.session, {});
    const entry = entries.find((item) => item.description === "Mercado")!;
    const { id, version, tenantId, origin, history, ruleId, ...details } =
      entry as never as Record<string, unknown>;
    void [tenantId, origin, history, ruleId];
    await context.ledger.update(context.session, id as string, {
      version,
      details: { ...details, description: "Editado por mim" },
    });
    const second = await commit(context, context.source);
    expect(second.counts.imported).toBe(0);
    const after = await context.ledger.get(context.session, id as string);
    expect(after.description).toBe("Editado por mim");
  });
  it("lists batches and finds the incomplete ones", async () => {
    const context = await setup();
    const batch = await commit(context, context.source);
    expect(await context.imports.list(context.session)).toHaveLength(1);
    const incomplete = await context.imports.incomplete(context.session);
    expect(incomplete).toEqual([
      expect.objectContaining({ id: batch.id, rejected: 1 }),
    ]);
  });
  it("corrects a rejected line without redoing the others", async () => {
    const context = await setup();
    const batch = await commit(context, context.source);
    const line = (
      await context.imports.get(context.session, batch.id)
    ).rows.find((row) => row.status === "rejected")!.line;
    const fixed = await context.imports.reprocess(context.session, batch.id, {
      corrections: [
        {
          line,
          date: "2026-10-03",
          amount: "10,00",
          description: "Corrigida",
        },
      ],
    });
    expect(fixed.counts).toMatchObject({ imported: 3, rejected: 0 });
    expect(await context.imports.incomplete(context.session)).toEqual([]);
    const { entries } = await context.ledger.query(context.session, {});
    expect(entries).toHaveLength(3);
  });
  it.each([
    ["no mapping for a CSV", { options: undefined }],
    ["an empty file", { content: "" }],
    ["a blank file name", { fileName: "  " }],
    ["an unknown format", { format: "xlsx" }],
  ])("refuses %s", async (_, change) => {
    const context = await setup();
    await expect(
      commit(context, { ...context.source, ...change }),
    ).rejects.toEqual(code("invalid"));
  });
  it("hides a batch from another tenant", async () => {
    const context = await setup();
    const batch = await commit(context, context.source);
    await expect(
      context.imports.get(context.access.start().token, batch.id),
    ).rejects.toEqual(code("notFound"));
  });
  it("cannot import into another tenant's account", async () => {
    const context = await setup();
    const other = context.access.start().token;
    await expect(
      context.imports.commit(other, {
        ...context.source,
        requestId: randomUUID(),
        decisions: [],
      }),
    ).rejects.toEqual(code("notFound"));
  });
  it("does not record an operations preview", async () => {
    const context = await setup();
    const body = {
      requestId: randomUUID(),
      fileName: "notas.csv",
      content: "x",
      accountId: context.account.id,
      apply: false,
      hasHeader: true,
      dateFormat: "dd/mm/yyyy",
      decimalSeparator: ",",
      mapping: { date: 0, ticker: 1, type: 2, quantity: 3, price: 4 },
    };
    await context.imports.importOperations(context.session, body);
    expect(await context.imports.list(context.session)).toEqual([]);
    await context.imports.importOperations(context.session, {
      ...body,
      apply: true,
    });
    expect(await context.imports.list(context.session)).toHaveLength(1);
  });
  it("validates an operations file", async () => {
    const context = await setup();
    await expect(
      context.imports.importOperations(context.session, { apply: true }),
    ).rejects.toEqual(code("invalid"));
  });
});

describe("notification center", () => {
  const today = "2026-11-01";
  const quiet = {
    agenda: { items: [] as object[] },
    budgets: { month: "2026-11", items: [] as object[] },
    projected: "100.00" as string | null,
    counts: {
      total: 0,
      byType: { "import-incomplete": 0, "balance-difference": 0 },
    },
  };
  async function setup(
    change: Partial<typeof quiet> = {},
    reportFiles?: ConstructorParameters<typeof Notifications>[6],
    clock = runtime.now,
  ) {
    const context = await workspace();
    const state: NotificationsState = { notifications: [], preferences: [] };
    const data = { ...quiet, ...change };
    const notifications = new Notifications(
      context.access,
      {
        read: async () => structuredClone(state),
        change: async (_, apply) => apply(state),
      },
      context.access,
      {
        agenda: async () => data.agenda,
        budgets: async () => data.budgets,
        projection: async () => ({
          projection: {
            until: "2026-12-01",
            consolidated: { projected: data.projected },
          },
        }),
      } as never,
      { counts: async () => data.counts } as never,
      { ...runtime, now: clock, today: () => today },
      reportFiles,
    );
    return { ...context, notifications, state };
  }
  const types = (items: { type: string }[]) => items.map((item) => item.type);
  it("reads the center without refreshing or changing the stored notifications", async () => {
    const { notifications, session, state } = await setup({
      projected: "-1.00",
    });
    expect((await notifications.center(session)).items).toEqual([]);
    expect(state.preferences).toEqual([]);
    await notifications.refresh(session);
    await notifications.markRead(session, "all");
    const before = structuredClone(state);
    expect((await notifications.center(session)).unread).toBe(0);
    expect(state).toEqual(before);
  });
  it("alerts once per PDF generation, defaults older preferences, and hides expired downloads", async () => {
    let clock = now;
    const file = {
      id: "synthetic-pdf",
      reportId: "synthetic-version",
      objectId: "first-upload",
      locale: "en",
      expiresAt: "2026-11-08T12:00:00.000Z",
    };
    const { notifications, session, state } = await setup(
      {},
      async () => [file],
      () => clock,
    );
    const oldPreferences = defaultPreferences("legacy");
    Reflect.deleteProperty(oldPreferences.types, "report-pdf-ready");
    state.preferences.push(oldPreferences);

    const initial = await notifications.refresh(session);
    expect(initial.unread).toBe(1);
    expect(initial.items[0]).toMatchObject({
      type: "report-pdf-ready",
      href: "/app/reports/synthetic-version?pdfLocale=en",
      params: { expiresAt: file.expiresAt },
    });
    await notifications.markRead(session, "all");
    expect((await notifications.refresh(session)).unread).toBe(0);
    clock = file.expiresAt;
    expect((await notifications.center(session)).items).toEqual([]);
    expect(await notifications.unread(session)).toBe(0);

    file.objectId = "replacement-upload";
    file.expiresAt = "2026-11-15T12:00:00.000Z";
    const regenerated = await notifications.refresh(session);
    expect(regenerated.unread).toBe(1);
    expect(regenerated.items[0]?.id).toBe(initial.items[0]?.id);
  });

  it("stays silent with nothing to say", async () => {
    const { notifications, session } = await setup();
    await expect(notifications.refresh(session)).resolves.toMatchObject({
      items: [],
      unread: 0,
    });
  });
  it("warns about a projected shortfall", async () => {
    const { notifications, session } = await setup({ projected: "-0.01" });
    const { items } = await notifications.refresh(session);
    expect(types(items)).toEqual(["projected-shortfall"]);
  });
  it("does not invent a shortfall from a missing projection", async () => {
    const { notifications, session } = await setup({ projected: null });
    const { items } = await notifications.refresh(session);
    expect(items).toEqual([]);
  });
  it("alerts only on bills, and only those still expected", async () => {
    const { notifications, session } = await setup({
      agenda: {
        items: [
          {
            kind: "expense",
            type: "invoice-due",
            refId: "a",
            date: today,
            title: "Fatura",
          },
          {
            kind: "expense",
            type: "occurrence",
            status: "expected",
            refId: "b",
            date: today,
            title: "Aluguel",
          },
          {
            kind: "expense",
            type: "occurrence",
            status: "paid",
            refId: "c",
            date: today,
            title: "Pago",
          },
          {
            kind: "income",
            type: "occurrence",
            status: "expected",
            refId: "d",
            date: today,
            title: "Salário",
          },
        ],
      },
    });
    const { items } = await notifications.refresh(session);
    expect(items.map((item) => item.params.name)).toEqual([
      "Fatura",
      "Aluguel",
    ]);
  });
  it("speaks only of budgets out of their normal state", async () => {
    const { notifications, session } = await setup({
      budgets: {
        month: "2026-11",
        items: [
          { budget: { id: "a", name: "Ok" }, result: { state: "ok" } },
          { budget: { id: "b", name: "Estourou" }, result: { state: "over" } },
          { budget: { id: "c", name: "Quase" }, result: { state: "near" } },
        ],
      },
    });
    const { items } = await notifications.refresh(session);
    const severity = Object.fromEntries(
      items.map((item) => [item.params.name, item.severity]),
    );
    expect(severity).toEqual({ Estourou: "warning", Quase: "info" });
  });
  it("groups the review queue in one alert, plus what needs attention", async () => {
    const { notifications, session } = await setup({
      counts: {
        total: 5,
        byType: { "import-incomplete": 2, "balance-difference": 1 },
      },
    });
    const { items } = await notifications.refresh(session);
    expect(types(items).sort()).toEqual([
      "balance-difference",
      "import-incomplete",
      "review-pending",
    ]);
  });
  it("marks one or all as read and updates the cheap count", async () => {
    const { notifications, session } = await setup({
      counts: {
        total: 5,
        byType: { "import-incomplete": 2, "balance-difference": 1 },
      },
    });
    const { items, unread } = await notifications.refresh(session);
    expect(unread).toBe(3);
    await expect(
      notifications.markRead(session, [items[0]!.id]),
    ).resolves.toEqual({ ok: true, unread: 2 });
    await expect(notifications.unread(session)).resolves.toBe(2);
    await expect(notifications.markRead(session, "all")).resolves.toEqual({
      ok: true,
      unread: 0,
    });
    await expect(notifications.unread(session)).resolves.toBe(0);
  });
  it("does not repeat an alert already read while its data is the same", async () => {
    const { notifications, session } = await setup({ projected: "-1.00" });
    await notifications.refresh(session);
    await notifications.markRead(session, "all");
    const { unread } = await notifications.refresh(session);
    expect(unread).toBe(0);
  });
  describe("preferences", () => {
    const valid = {
      version: 0,
      types: defaultPreferences("synthetic").types,
      digestHour: 8,
      digestWeekday: 1,
      quietStart: null,
      quietEnd: null,
      mutedUntil: null,
      dueSoonDays: 7,
    };
    it("saves the first time and detects a stale second write", async () => {
      const { notifications, session, state } = await setup();
      await notifications.savePreferences(session, valid);
      expect(state.preferences[0]!.dueSoonDays).toBe(7);
      state.preferences[0]!.version = 4;
      await expect(
        notifications.savePreferences(session, { ...valid, version: 3 }),
      ).rejects.toEqual(code("conflict"));
    });
    it.each([
      ["an hour out of range", { digestHour: 24 }],
      ["a weekday out of range", { digestWeekday: 7 }],
      ["no reminder window", { dueSoonDays: 0 }],
      [
        "an unknown type",
        {
          types: {
            ...defaultPreferences("synthetic").types,
            nothing: { enabled: true, frequency: "daily" },
          },
        },
      ],
      [
        "a frequency that does not exist",
        {
          types: {
            ...defaultPreferences("synthetic").types,
            budget: { enabled: true, frequency: "hourly" },
          },
        },
      ],
      ["an extra field", { extra: true }],
    ])("refuses %s", async (_, change) => {
      const { notifications, session } = await setup();
      await expect(
        notifications.savePreferences(session, { ...valid, ...change }),
      ).rejects.toEqual(code("invalid"));
    });
  });
});

describe("month overview", () => {
  function setup(
    today: string,
    totals: { income: string; expense: string; result: string } | null = null,
    before = totals,
  ) {
    const query = vi.fn(async (_: unknown, filter: { from: string }) => ({
      totals: filter.from.startsWith(today.slice(0, 7)) ? totals : before,
      merchants: [],
      charts: { categories: Array.from({ length: 8 }, (_, id) => ({ id })) },
      unconverted: [{}, {}],
    }));
    const services = {
      ledger: { query, labels: async () => [] },
      balances: {},
      cards: {
        overview: async () => [],
        purchases: async () => ({
          total: "0.00",
          count: 0,
          incomplete: false,
          categories: [],
        }),
      },
      planning: {
        agenda: async () => ({ items: [] }),
        freeToSpend: async () => null,
        budgets: async () => ({ items: [] }),
        goals: async () => ({ items: [] }),
      },
      investments: { netWorthSeries: async () => [] },
      review: { counts: async () => ({ total: 0, byType: {} }) },
    };
    const overview = new Overview(
      { authorize: async () => ({}) } as never,
      services as never,
      () => today,
    );
    return { overview, query };
  }
  it("compares a month in progress with the same days of the previous one", async () => {
    const { overview } = setup("2026-11-10");
    const result = await overview.month("s");
    expect(result.inProgress).toBe(true);
    expect(result.period).toEqual({ from: "2026-11-01", to: "2026-11-10" });
    expect(result.reference).toEqual({ from: "2026-10-01", to: "2026-10-10" });
  });
  it("uses the whole month once it has closed", async () => {
    const { overview } = setup("2026-11-10");
    const result = await overview.month("s", { month: "2026-02" });
    expect(result.inProgress).toBe(false);
    expect(result.period.to).toBe("2026-02-28");
  });
  it("never reads a day past the end of a shorter previous month", async () => {
    const { overview } = setup("2026-03-31");
    const result = await overview.month("s");
    expect(result.reference).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("does not invent a change without totals on both sides", async () => {
    const { overview } = setup("2026-11-10", null);
    const { comparison } = await overview.month("s");
    expect(comparison).toEqual({ income: null, expense: null, result: null });
  });
  it("gives the amount but no percent against a zero base", async () => {
    const zero = { income: "0.00", expense: "0.00", result: "0.00" };
    const { overview } = setup(
      "2026-11-10",
      { income: "100.00", expense: "0.00", result: "100.00" },
      zero,
    );
    const { comparison } = await overview.month("s");
    expect(comparison.income).toEqual({ amount: "100.00", percent: null });
  });
  it("computes the percent over the absolute base", async () => {
    const { overview } = setup(
      "2026-11-10",
      { income: "150.00", expense: "50.00", result: "-50.00" },
      { income: "100.00", expense: "100.00", result: "-100.00" },
    );
    const { comparison } = await overview.month("s");
    expect(comparison.income).toEqual({ amount: "50.00", percent: "50.0" });
    expect(comparison.expense).toEqual({ amount: "-50.00", percent: "-50.0" });
    expect(comparison.result).toEqual({ amount: "50.00", percent: "50.0" });
  });
  it("keeps the top five categories and counts what lacks a rate", async () => {
    const { overview } = setup("2026-11-10");
    const result = await overview.month("s");
    expect(result.categories).toHaveLength(5);
    expect(result.unconverted).toBe(2);
  });
  it("forwards the account filter to both periods", async () => {
    const { overview, query } = setup("2026-11-10");
    const accountIds = [randomUUID()];
    await overview.month("s", { accountIds });
    expect(query).toHaveBeenCalledTimes(2);
    for (const [, filter] of query.mock.calls)
      expect(filter).toMatchObject({ accountIds });
  });
  it.each([
    [{ month: "2026-13" }],
    [{ month: "novembro" }],
    [{ accountIds: ["x"] }],
    [{ extra: 1 }],
  ])("refuses the query %j", async (input) => {
    const { overview } = setup("2026-11-10");
    await expect(overview.month("s", input)).rejects.toEqual(code("invalid"));
  });
  it("authorizes before doing any work", async () => {
    const query = vi.fn();
    const overview = new Overview(
      {
        authorize: async () => {
          throw Object.assign(new Error(), { code: "unauthenticated" });
        },
      } as never,
      { ledger: { query } } as never,
      () => "2026-11-10",
    );
    await expect(overview.month("s")).rejects.toEqual(code("unauthenticated"));
    expect(query).not.toHaveBeenCalled();
  });

  it("returns only visible home data and isolates authorized account filters", async () => {
    const { access, accounts, ledger, session, account, entry } =
      await workspace();
    const otherSession = access.start().token;
    const other = await accounts.create(otherSession, {
      nickname: "Outra conta sintética",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    await entry({
      date: "2026-11-05",
      description: "Descrição sintética exclusiva do lançamento",
      amount: "25.50",
    });
    const overview = new Overview(
      access,
      {
        accounts,
        ledger,
        balances: {
          summaries: async () => [
            {
              accountId: account.id,
              presentation: "100.00",
              movementsBeforeReference: 2,
            },
          ],
        },
        cards: {
          overview: async () => [],
          purchases: async () => ({
            total: "0.00",
            count: 0,
            incomplete: false,
            categories: [],
          }),
        },
        planning: {
          agenda: async () => ({ items: [] }),
          freeToSpend: async () => null,
          budgets: async () => ({ items: [] }),
          goals: async () => ({ items: [] }),
        },
        investments: { netWorthSeries: async () => [] },
        review: { counts: async () => ({ total: 0, byType: {} }) },
      } as never,
      () => "2026-11-10",
    );

    const a = await overview.page(session, {
      month: "2026-11",
      accountIds: [account.id],
    });
    expect(a.accounts).toEqual([
      { id: account.id, nickname: account.nickname, currency: "BRL" },
    ]);
    expect(a.balance).toEqual({
      knownCount: 1,
      total: "100.00",
      missing: 0,
      beforeReference: 2,
    });
    expect(a.data?.totals?.expense).toBe("25.50");
    expect(a.monthly.every((point) => Object.keys(point).length === 5)).toBe(
      true,
    );
    expect(a.data).not.toHaveProperty("referenceTotals");
    expect(JSON.stringify(a)).not.toContain(
      "Descrição sintética exclusiva do lançamento",
    );

    const b = await overview.page(otherSession, {
      month: "2026-11",
      accountIds: [other.id],
    });
    expect(b.accounts).toEqual([
      { id: other.id, nickname: other.nickname, currency: "BRL" },
    ]);
    expect(b.data?.merchants).toEqual([]);
    expect(b.balance?.knownCount).toBe(0);
    const forbidden = await overview.page(otherSession, {
      accountIds: [account.id],
    });
    expect(forbidden.data).toBeNull();
    expect(forbidden.monthly).toEqual([]);
    await expect(overview.page(undefined)).rejects.toEqual(
      code("unauthenticated"),
    );
  });
});

describe("full export", () => {
  function setup() {
    const entry = {
      id: "e",
      version: 1,
      amount: "10.00",
      kind: "expense",
      history: [],
      origin: { type: "manual" },
    };
    const sources = {
      accounts: { list: async () => [] },
      ledger: {
        readLedger: async () => ({
          entries: [entry],
          labels: [],
          rules: [],
          views: [],
          rates: [],
          reconciliations: [],
          imports: [],
          batches: [],
          dismissals: [],
          attachments: [
            {
              id: "a",
              entryId: "e",
              fileName: "recibo.pdf",
              contentType: "application/pdf",
              size: 3,
              recordedAt: now,
              objectKey: "tenants/secret/attachments/a",
            },
          ],
        }),
      },
      balances: { list: async () => [] },
      cards: {
        read: async () => ({ cards: [], charges: [], obligations: [] }),
      },
      planning: {
        read: async () => ({
          budgets: [],
          envelopes: [],
          goals: [],
          recurrences: [],
          scenarios: [],
        }),
      },
      investments: {
        read: async () => ({
          assets: [],
          declarations: [],
          operations: [],
          events: [],
          quotes: [],
          incomes: [],
          items: [],
        }),
      },
      sharing: { read: async () => ({ expenses: [], obligations: [] }) },
      reports: {
        read: async () => ({ versions: [], schedules: [], closings: [] }),
      },
      notifications: {
        read: async () => ({ notifications: [], preferences: [] }),
      },
    };
    const authorize = vi.fn(async () => ({}));
    return {
      exporter: new FullExport(
        { authorize } as never,
        sources as never,
        () => now,
      ),
      authorize,
    };
  }
  it("identifies its documented format", async () => {
    const { exporter } = setup();
    await expect(exporter.build("s")).resolves.toMatchObject({
      format: "vintilha.full-export",
      formatVersion: 1,
      generatedAt: now,
    });
  });
  it("describes attachments without revealing where they are stored", async () => {
    const { exporter } = setup();
    const data = await exporter.build("s");
    expect(data.attachments[0]).toMatchObject({ fileName: "recibo.pdf" });
    expect(JSON.stringify(data)).not.toContain("objectKey");
    expect(JSON.stringify(data)).not.toContain("tenants/secret");
  });
  it("needs read permission on every area", async () => {
    const { exporter, authorize } = setup();
    await exporter.build("s");
    const asked = authorize.mock.calls.map((call) => (call as unknown[])[1]);
    expect(asked).toEqual(
      expect.arrayContaining([
        "accounts:read",
        "ledger:read",
        "balances:read",
        "cards:read",
        "planning:read",
        "investments:read",
        "sharing:read",
        "reports:read",
        "notifications:read",
      ]),
    );
  });
  it("exports no secret-bearing collection", async () => {
    const { exporter } = setup();
    const keys = Object.keys(await exporter.build("s"));
    expect(
      keys.filter((key) => /token|secret|key|password/iu.test(key)),
    ).toEqual([]);
  });
});

describe("broker operations file", () => {
  const assets = [{ id: "a1", ticker: "PETR4" }] as unknown as Asset[];
  const base = {
    accountId: "acc",
    hasHeader: true,
    delimiter: ";" as const,
    dateFormat: "dd/mm/yyyy" as const,
    decimalSeparator: "," as const,
    mapping: { date: 0, ticker: 1, type: 2, quantity: 3, price: 4, costs: 5 },
  };
  const rows = (lines: string[], existing: Operation[] = []) =>
    linesFromCsvRows(
      { ...base, content: ["d;t;o;q;p;c", ...lines].join("\n") },
      assets,
      existing,
    );
  it("reads a purchase, numbering lines as the file does", () => {
    expect(rows(["01/10/2026;petr4;C;10;30,50;1,20"])[0]).toMatchObject({
      line: 2,
      ticker: "PETR4",
      assetId: "a1",
      type: "buy",
      date: "2026-10-01",
      quantity: "10",
      status: "new",
      reason: null,
    });
  });
  it.each([
    ["Venda", "sell"],
    ["SELL", "sell"],
    ["compra", "buy"],
    ["buy", "buy"],
  ])("understands the operation %s", (text, type) => {
    expect(rows([`01/10/2026;PETR4;${text};1;1,00;0,00`])[0]!.type).toBe(type);
  });
  it.each([
    ["an unknown ticker", "01/10/2026;XXXX3;C;1;1,00;0", "unknownTicker"],
    ["an unknown operation", "01/10/2026;PETR4;Z;1;1,00;0", "invalidType"],
    ["a bad date", "99/99/2026;PETR4;C;1;1,00;0", "invalidDate"],
    ["a zero quantity", "01/10/2026;PETR4;C;0;1,00;0", "invalidQuantity"],
    ["a negative quantity", "01/10/2026;PETR4;C;-1;1,00;0", "invalidQuantity"],
    ["a negative price", "01/10/2026;PETR4;C;1;-1,00;0", "invalidPrice"],
    ["unreadable costs", "01/10/2026;PETR4;C;1;1,00;abc", "invalidCosts"],
  ])("rejects %s, never creating an asset", (_, line, reason) => {
    expect(rows([line])[0]).toMatchObject({ status: "rejected", reason });
  });
  it("recognizes a re-imported line", () => {
    const [first] = rows(["01/10/2026;PETR4;C;10;30,50;1,20"]);
    const again = rows(
      ["01/10/2026;PETR4;C;10;30,50;1,20"],
      [{ externalId: first!.externalId } as Operation],
    );
    expect(again[0]!.status).toBe("duplicate");
  });
  it("keeps two equal trades in one file as two operations", () => {
    const line = "01/10/2026;PETR4;C;10;30,50;1,20";
    const [one, two] = rows([line, line]);
    expect(one!.externalId).not.toBe(two!.externalId);
    expect(two!.status).toBe("new");
  });
  it("treats absent costs as zero when no column is mapped", () => {
    const [row] = linesFromCsvRows(
      {
        ...base,
        mapping: { ...base.mapping, costs: null },
        content: "d;t;o;q;p\n01/10/2026;PETR4;C;1;1,00",
      },
      assets,
      [],
    );
    expect(row!.costs).toBe("0.00");
  });
  it("refuses a file beyond the line limit", () => {
    expect(() =>
      rows(Array.from({ length: 5001 }, () => "01/10/2026;PETR4;C;1;1,00;0")),
    ).toThrow("Too many lines");
  });
});

describe("todayInBrazil", () => {
  it.each([
    ["2026-11-01T02:59:00.000Z", "2026-10-31"],
    ["2026-11-01T03:00:00.000Z", "2026-11-01"],
    ["2027-01-01T01:00:00.000Z", "2026-12-31"],
  ])("reads %s as %s in São Paulo", (instant, expected) => {
    expect(todayInBrazil(new Date(instant))).toBe(expected);
  });
});
