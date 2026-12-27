import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Balances } from "@/modules/balances/application/balances";
import {
  toBalanceReference,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Cards, type CardsState } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import { OpenFinance } from "@/modules/open-finance/application";
import {
  FinanceFailure,
  type FinanceKeys,
  type FinanceKeyStore,
  type FinanceRepository,
  type FinanceResource,
  type FinanceState,
  type FinanceTransaction,
  type OpenFinanceConnector,
  type StoredFinanceKeys,
} from "@/modules/open-finance/ports";
import { financeReferenceId, financeTestOnly } from "@/bootstrap/open-finance";
import {
  splitFinanceConnection,
  joinFinanceConnection,
} from "@/adapters/postgres/open-finance";
import { MemoryState, memoryRepository } from "./memory-state";
const now = "2026-11-07T12:00:00.000Z";
const itemId = "a1000000-0000-4000-a000-000000000001";
const otherItem = "a1000000-0000-4000-a000-000000000002";
const pair: FinanceKeys = {
  clientId: "synthetic-client-3f2a",
  clientSecret: "synthetic-secret",
};
const resource = (): FinanceResource => ({
  externalId: "accounts:synthetic-account",
  kind: "account",
  name: "Conta Sintética",
  currency: "BRL",
  balance: "1234.56",
  balanceAt: now,
  providerUpdatedAt: now,
  quantity: null,
  unitPrice: null,
  ticker: null,
  assetClass: "fixed-income",
  partial: false,
  transactions: [
    {
      externalId: "synthetic-tx",
      date: "2026-11-01",
      amount: "42.10",
      currency: "BRL",
      description: "Compra sintética",
      credit: false,
      status: "posted",
      categoryHint: "SUGGESTION",
      cycle: null,
      installments: 1,
      installmentNumber: null,
      review: false,
    },
  ],
});
async function setup() {
  const workspace = new SyntheticWorkspace(),
    session = workspace.start().token,
    other = workspace.start().token;
  const accounts = new Accounts(workspace, workspace);
  const ledger = new Ledger(workspace, workspace, workspace, {
    id: randomUUID,
    now: () => now,
  });
  const cardState = new MemoryState<CardsState>(
    { cards: [], charges: [], obligations: [] },
    ["charges"],
  );
  const balanceState = new MemoryState<BalancesState>({ references: [] });
  const balances = new Balances(
    workspace,
    {
      list: async () =>
        (await balanceState.read()).references.map(toBalanceReference),
      change: (context, change) => balanceState.change(context, change),
    },
    workspace,
    workspace,
    () => now,
  );
  const cards = new Cards(
    workspace,
    memoryRepository(cardState, workspace),
    workspace,
    workspace,
    {
      id: randomUUID,
      now: () => "2026-11-10T12:00:00.000Z",
      today: () => "2026-11-07",
    },
  );
  const states = new Map<string, FinanceState>();
  const repository: FinanceRepository = {
    read: async (context) =>
      structuredClone(states.get(context.tenantId) ?? { connections: [] }),
    exclusive: async (context, readContext, action) =>
      action(
        () => repository.read(readContext),
        async (state) => {
          states.set(context.tenantId, structuredClone(state));
        },
      ),
  };
  let resources = [resource()];
  let status: "authorised" | "pending" | "expired" = "authorised";
  const keyRows = new Map<string, StoredFinanceKeys>();
  const keys: FinanceKeyStore = {
    status: async ({ tenantId }) => {
      const row = keyRows.get(tenantId);
      if (!row) return null;
      const { hint, savedAt, refusedAt } = row;
      return { hint, savedAt, refusedAt };
    },
    read: async ({ tenantId }) =>
      structuredClone(keyRows.get(tenantId) ?? null),
    save: async ({ tenantId }, row) => void keyRows.set(tenantId, row),
    refuse: async ({ tenantId }, savedAt, at) => {
      const row = keyRows.get(tenantId);
      if (row?.savedAt === savedAt) row.refusedAt = at;
    },
    remove: async ({ tenantId }) => void keyRows.delete(tenantId),
  };
  const connector: OpenFinanceConnector = {
    verify: vi.fn(async () => {}),
    consent: vi.fn(async (externalId) => ({
      externalId,
      status,
      partial: false,
      awaitingResources: false,
    })),
    resources: vi.fn(async (_id, product) => ({
      data: structuredClone(resources)
        .filter(({ kind }) => `${kind}s` === product)
        .map((r) => ({ ...r, transactions: [] })),
      nextCursor: null,
    })),
    transactions: vi.fn(async (r) => ({
      data: structuredClone(
        resources.find((v) => v.externalId === r.externalId)!.transactions,
      ),
      nextCursor: null,
    })),
  };
  const investments = {
    assets: vi.fn(async () => []),
    createAsset: vi.fn(async () => ({ id: randomUUID() })),
    importConnectedPosition: vi.fn(async () => "created"),
    importConnectedQuote: vi.fn(async () => "created"),
  } as unknown as Investments;
  const connect = vi.fn<(own: FinanceKeys) => typeof connector>(
    () => connector,
  );
  const service = new OpenFinance(
    workspace,
    repository,
    keys,
    connect,
    { accounts, ledger, cards, investments, balances },
    {
      id: randomUUID,
      now: () => now,
      referenceId: financeReferenceId,
      testOnly: false,
    },
  );
  await service.saveKeys(session, pair);
  const create = async (name = "Banco Sintético", item = itemId) => {
    const linked = await service.link(session, {
      bank: { name },
      itemId: item,
    });
    if (linked.outcome !== "linked") throw new Error(linked.outcome);
    return linked;
  };
  const confirm = async (localId: string | null = null) => {
    const { id } = await create();
    const preview = (await service.preview(session, id)) as {
      revision: string;
    };
    const body = {
      revision: preview.revision,
      selections: [
        { externalId: resource().externalId, localId, create: !localId },
      ],
    };
    return { id, body, result: await service.confirm(session, id, body) };
  };
  return {
    service,
    create,
    confirm,
    session,
    other,
    accounts,
    ledger,
    cards,
    connector,
    connect,
    investments,
    balances,
    states,
    keyRows,
    setResources: (value: FinanceResource[]) => {
      resources = value;
    },
    setStatus: (value: typeof status) => {
      status = value;
    },
  };
}
const failure = (code: string) => expect.objectContaining({ code });
describe("the person's own keys", () => {
  it("opens the bank with the keys of who asked, and tells only how they end", async () => {
    const s = await setup();
    expect(s.connect).toHaveBeenLastCalledWith(pair);
    const view = await s.service.overview(s.session);
    expect(view.keys).toEqual({ hint: "3f2a", refusedAt: null });
    expect(JSON.stringify(view)).not.toMatch(/synthetic-(client|secret)/u);
    // Another person of the same installation starts without any, and cannot borrow them.
    expect((await s.service.overview(s.other)).keys).toBeNull();
    s.connect.mockClear();
    await expect(
      s.service.link(s.other, { bank: { name: "Banco" }, itemId }),
    ).rejects.toEqual(failure("conflict"));
    expect(s.connect).not.toHaveBeenCalled();
  });
  it("keeps the pair that works when the new one is refused or could not be checked", async () => {
    const s = await setup();
    const wrong = { clientId: "wrong", clientSecret: "wrong" };
    vi.mocked(s.connector.verify)
      .mockRejectedValueOnce(new FinanceFailure("authentication"))
      .mockRejectedValueOnce(new FinanceFailure("network"));
    expect(await s.service.saveKeys(s.session, wrong)).toEqual({
      outcome: "refused",
    });
    await expect(s.service.saveKeys(s.session, wrong)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect([...s.keyRows.values()]).toMatchObject([pair]);
    for (const input of [{}, { ...pair, clientSecret: " " }, { ...pair, x: 1 }])
      await expect(s.service.saveKeys(s.session, input)).rejects.toEqual(
        failure("invalid"),
      );
  });
  it("stops every reading once Pluggy refuses them, and reads again with another pair", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    vi.mocked(s.connector.consent).mockRejectedValueOnce(
      new FinanceFailure("authentication"),
    );
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect((await s.service.overview(s.session)).keys!.refusedAt).toBe(now);
    s.connect.mockClear();
    await s.service.runDue(s.session);
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    expect(s.connect).not.toHaveBeenCalled();
    await s.service.saveKeys(s.session, { ...pair, clientSecret: "another" });
    const view = await s.service.overview(s.session);
    expect(view.keys!.refusedAt).toBeNull();
    // Due at once, instead of three hours from now.
    expect(view.connections[0]!.nextSyncAt).toBeNull();
    vi.mocked(s.connector.consent).mockClear();
    await s.service.runDue(s.session);
    expect(s.connector.consent).toHaveBeenCalledTimes(1);
  });
  it("removes them and keeps the banks with all they brought", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    await s.service.removeKeys(s.session);
    expect(s.keyRows.size).toBe(0);
    const view = await s.service.overview(s.session);
    expect(view.keys).toBeNull();
    expect(view.connections.map((c) => c.id)).toEqual([id]);
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
    vi.mocked(s.connector.consent).mockClear();
    await s.service.runDue(s.session);
    expect(s.connector.consent).not.toHaveBeenCalled();
  });
  it.each([
    [{ NODE_ENV: "development" }, true],
    [{ NODE_ENV: "test" }, true],
    [{}, true],
    [{ NODE_ENV: "production" }, false],
  ])("takes only test banks in %j: %s", (env, expected) => {
    expect(financeTestOnly(env)).toBe(expected);
  });
});
describe("the identifier of a bank", () => {
  const nubank = { institutionId: "nubank" };
  it("records the bank the person chose, by the catalog or by the name typed", async () => {
    const s = await setup();
    await s.service.link(s.session, { bank: nubank, itemId });
    await s.create("Cooperativa Sintética", otherItem);
    const { connections } = await s.service.overview(s.session);
    expect(
      connections.map((c) => [c.institutionName, c.catalogId, c.itemHint]),
    ).toEqual([
      [expect.any(String), "nubank", "0001"],
      ["Cooperativa Sintética", null, "0002"],
    ]);
    expect(JSON.stringify(connections)).not.toContain(itemId);
  });
  it.each([
    ["not-found", "not-found"],
    ["test-only", "test-only"],
    ["authentication", "refused"],
  ] as const)(
    "records nothing when the bank answers %s",
    async (code, outcome) => {
      const s = await setup();
      vi.mocked(s.connector.consent).mockRejectedValueOnce(
        new FinanceFailure(code),
      );
      expect(await s.service.link(s.session, { bank: nubank, itemId })).toEqual(
        {
          outcome,
        },
      );
      const view = await s.service.overview(s.session);
      expect(view.connections).toEqual([]);
      expect(!!view.keys!.refusedAt).toBe(outcome === "refused");
    },
  );
  it("records nothing when the bank could not be asked", async () => {
    const s = await setup();
    vi.mocked(s.connector.consent).mockRejectedValueOnce(
      new FinanceFailure("network"),
    );
    await expect(s.create()).rejects.toEqual(failure("serviceUnavailable"));
    expect((await s.service.overview(s.session)).connections).toEqual([]);
  });
  it("goes on from a bank left halfway, and never gives one identifier to two banks", async () => {
    const s = await setup();
    const { id } = await s.create();
    expect(await s.create()).toEqual({ outcome: "linked", id });
    const other = { bank: { name: "Outro Banco" }, itemId };
    const taken = { outcome: "taken", bank: "Banco Sintético" };
    expect(await s.service.link(s.session, other)).toEqual(taken);
    const { id: second } = await s.create("Outro Banco", otherItem);
    expect(await s.service.relink(s.session, second, { itemId })).toEqual(
      taken,
    );
    // It is taken only in the space of who has it.
    await s.service.saveKeys(s.other, pair);
    expect(await s.service.link(s.other, other)).toMatchObject({
      outcome: "linked",
    });
  });
  it("changes the identifier of a bank and brings it in again without duplicating its history", async () => {
    const s = await setup(),
      { id, body } = await s.confirm();
    const before = (await s.ledger.query(s.session, {})).entries;
    expect(
      await s.service.relink(s.session, id, { itemId: otherItem }),
    ).toEqual({ outcome: "linked", id });
    expect((await s.service.overview(s.session)).connections).toMatchObject([
      { id, itemHint: "0002", confirmedAt: null },
    ]);
    const { revision } = await s.service.preview(s.session, id);
    await s.service.confirm(s.session, id, { ...body, revision });
    expect((await s.ledger.query(s.session, {})).entries).toEqual(before);
    expect(await s.accounts.list(s.session)).toHaveLength(1);
  });
  it.each([
    { itemId },
    { bank: { institutionId: "unknown" }, itemId },
    { bank: { name: " " }, itemId },
    { bank: nubank, itemId: "a1000000" },
    { bank: nubank, itemId, cpf: "12345678900" },
  ])("refuses %j", async (input) => {
    const s = await setup();
    await expect(s.service.link(s.session, input)).rejects.toEqual(
      failure("invalid"),
    );
  });
});
describe("preview and application import", () => {
  it("writes no local financial record before explicit confirmation, then creates through use cases", async () => {
    const s = await setup(),
      { id } = await s.create();
    const preview = (await s.service.preview(s.session, id)) as {
      revision: string;
      resources: unknown[];
    };
    expect(preview.resources).toHaveLength(1);
    expect(await s.accounts.list(s.session)).toHaveLength(0);
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(0);
    const result = await s.service.confirm(s.session, id, {
      revision: preview.revision,
      selections: [
        { externalId: resource().externalId, localId: null, create: true },
      ],
    });
    expect(result).toMatchObject({ created: 2, associated: 0, failed: 0 });
    expect((await s.ledger.query(s.session, {})).entries[0]).toMatchObject({
      amount: "42.10",
      categoryId: null,
      origin: { type: "import", connectionId: id },
    });
  });
  it("associates existing accounts and retries confirmation/sync without duplication", async () => {
    const s = await setup();
    const local = await s.accounts.create(s.session, {
      nickname: "Nome manual",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    const { id, body } = await s.confirm(local.id);
    expect(await s.service.confirm(s.session, id, body)).toMatchObject({
      associated: 1,
      created: 1,
    });
    expect(await s.service.sync(s.session, id)).toMatchObject({
      duplicates: 1,
      created: 0,
    });
    expect((await s.accounts.get(s.session, local.id)).nickname).toBe(
      "Nome manual",
    );
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
  });
  it("preserves manual corrections and does not erase or zero history on empty responses", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    const entry = (await s.ledger.query(s.session, {})).entries[0]!;
    const details = {
      kind: entry.kind,
      amount: "43.00",
      currency: entry.currency,
      accountId: entry.accountId,
      destinationAccountId: null,
      date: entry.date,
      destinationDate: null,
      description: "Minha descrição",
      payee: "",
      notes: "Nota manual",
      categoryId: null,
      tagIds: [],
      status: entry.status,
    };
    await s.ledger.update(s.session, entry.id, {
      version: entry.version,
      details,
    });
    expect(await s.service.sync(s.session, id)).toMatchObject({ created: 0 });
    s.setResources([]);
    expect(await s.service.sync(s.session, id)).toMatchObject({
      partial: true,
    });
    expect(await s.ledger.get(s.session, entry.id)).toMatchObject({
      amount: "43.00",
      notes: "Nota manual",
      description: "Minha descrição",
    });
  });
  it("recognizes a pending movement becoming posted by its stable source id", async () => {
    const s = await setup(),
      pending = resource();
    pending.transactions[0]!.status = "pending";
    s.setResources([pending]);
    const { id } = await s.confirm();
    s.setResources([resource()]);
    expect(await s.service.sync(s.session, id)).toMatchObject({
      updated: 1,
      created: 0,
    });
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
    expect((await s.ledger.query(s.session, {})).entries[0]!.status).toBe(
      "posted",
    );
  });
  it("never resurrects a locally removed imported record", async () => {
    const s = await setup(),
      { id } = await s.confirm(),
      entry = (await s.ledger.query(s.session, {})).entries[0]!;
    await s.ledger.remove(s.session, entry.id, { version: entry.version });
    expect(await s.service.sync(s.session, id)).toMatchObject({
      review: 1,
      created: 0,
    });
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(0);
  });
  it("rejects another tenant's connection and another tenant's local account before any import", async () => {
    const s = await setup(),
      { id } = await s.create();
    await s.service.saveKeys(s.other, pair);
    for (const method of ["preview", "sync", "revoke"] as const)
      await expect(s.service[method](s.other, id)).rejects.toEqual(
        failure("notFound"),
      );
    const other = await s.accounts.create(s.other, {
      nickname: "Outro tenant",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    const preview = (await s.service.preview(s.session, id)) as {
      revision: string;
    };
    await expect(
      s.service.confirm(s.session, id, {
        revision: preview.revision,
        selections: [
          {
            externalId: resource().externalId,
            localId: other.id,
            create: false,
          },
        ],
      }),
    ).rejects.toEqual(failure("notFound"));
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(0);
  });
  it("requires initial confirmation, a current revision, and valid selections", async () => {
    const s = await setup(),
      { id } = await s.create();
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    await expect(
      s.service.confirm(s.session, id, {
        revision: randomUUID(),
        selections: [],
      }),
    ).rejects.toEqual(failure("invalid"));
    s.setStatus("pending");
    await expect(s.service.preview(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
  });
  it("disconnects here alone: reading stops, history stays and the bank is not called", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    vi.mocked(s.connector.consent).mockClear();
    await s.service.revoke(s.session, id);
    expect((await s.service.overview(s.session)).connections[0]!.status).toBe(
      "revoked",
    );
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    expect(s.connector.consent).not.toHaveBeenCalled();
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
  });
  it("splits monetary preview fields from readable metadata without losing precision", async () => {
    const s = await setup(),
      { id } = await s.create();
    await s.service.preview(s.session, id);
    const connection = [...s.states.values()][0]!.connections[0]!;
    const stored = splitFinanceConnection(connection);
    const { values, ...metadata } = stored;
    expect(JSON.stringify(metadata)).not.toContain("1234.56");
    expect(JSON.stringify(metadata)).not.toContain("42.10");
    expect(values).toMatchObject({
      "0:balance": "1234.56",
      "0:transaction:0": "42.10",
    });
    expect(joinFinanceConnection(stored)).toEqual(connection);
  });
  it("bounds repeated cursors and rejects foreign provider resource responses", async () => {
    const s = await setup(),
      { id } = await s.create();
    vi.mocked(s.connector.resources).mockResolvedValue({
      data: [],
      nextCursor: "same",
    });
    await expect(s.service.preview(s.session, id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect(await s.accounts.list(s.session)).toHaveLength(0);
  });
  it("resumes failed pagination from the saved cursor without materializing the ledger", async () => {
    const s = await setup(),
      { id } = await s.create();
    const second = {
      ...resource().transactions[0]!,
      externalId: "second",
      amount: "5.20",
    };
    vi.mocked(s.connector.transactions)
      .mockResolvedValueOnce({
        data: resource().transactions,
        nextCursor: "page-two",
      })
      .mockRejectedValueOnce(new FinanceFailure("network"))
      .mockResolvedValueOnce({ data: [second], nextCursor: null });
    await expect(s.service.preview(s.session, id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(0);
    const preview = await s.service.preview(s.session, id);
    expect(preview.resources[0]).toMatchObject({ transactions: 2 });
    expect(
      vi.mocked(s.connector.transactions).mock.calls.map((c) => c[1]),
    ).toEqual([null, "page-two", "page-two"]);
  });
  it("reconnects a revoked bank through a new preview without duplicating its history", async () => {
    const s = await setup(),
      { id, body } = await s.confirm();
    const before = (await s.ledger.query(s.session, {})).entries;
    await s.service.revoke(s.session, id);
    expect(await s.create()).toEqual({ outcome: "linked", id });
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    const { revision } = await s.service.preview(s.session, id);
    await s.service.confirm(s.session, id, { ...body, revision });
    expect((await s.ledger.query(s.session, {})).entries).toEqual(before);
    expect(await s.accounts.list(s.session)).toHaveLength(1);
  });
  it("asks only about records the person keeps by hand, and never twice about the same one", async () => {
    const s = await setup();
    const mine = await s.accounts.create(s.session, {
      nickname: "Minha conta",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    const { id } = await s.create();
    const first = await s.service.preview(s.session, id);
    expect(first.resources[0]).toMatchObject({
      localId: null,
      candidates: [{ id: mine.id, nickname: "Minha conta" }],
    });
    await s.service.confirm(s.session, id, {
      revision: first.revision,
      selections: [
        {
          externalId: first.resources[0]!.externalId,
          localId: mine.id,
          create: false,
        },
      ],
    });
    await s.service.revoke(s.session, id);
    await s.create();
    expect((await s.service.preview(s.session, id)).resources[0]).toMatchObject(
      { localId: mine.id, candidates: [] },
    );
  });
  it("tells since when there is data and what each reading brought, also after disconnecting", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    const [account] = await s.accounts.list(s.session);
    const connected = (await s.service.overview(s.session)).connections[0]!;
    expect(connected).toMatchObject({
      since: resource().transactions[0]!.date,
      links: [{ kind: "account", localId: account!.id, count: 1 }],
      // The account it created is not a movement.
      readings: [{ at: now, entries: 1, failed: 0 }],
    });
    s.setResources([{ ...resource(), transactions: [] }]);
    await s.service.sync(s.session, id);
    await s.service.revoke(s.session, id);
    const revoked = (await s.service.overview(s.session)).connections[0]!;
    expect(revoked).toMatchObject({
      since: connected.since,
      links: connected.links,
    });
    expect(revoked.readings.map(({ entries }) => entries)).toEqual([0, 1]);
    expect((await s.service.overview(s.other)).connections).toEqual([]);
  });
  it("names what failed to come in, and forgets it once it does", async () => {
    const s = await setup();
    const spy = vi
      .spyOn(s.ledger, "importConnected")
      .mockRejectedValueOnce(new Error("synthetic"));
    const { id, result } = await s.confirm();
    const [account] = await s.accounts.list(s.session);
    expect(result).toMatchObject({
      failed: 1,
      partial: true,
      failedNames: [account!.nickname],
    });
    expect(
      (await s.service.overview(s.session)).connections[0]!.lastResult,
    ).toEqual(result);
    spy.mockRestore();
    const synced = await s.service.sync(s.session, id);
    expect(synced).toMatchObject({ created: 1, failed: 0 });
    expect(synced.failedNames).toBeUndefined();
  });
  it("records sync failure and backs off without losing the latest ledger or preview", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    vi.mocked(s.connector.resources).mockRejectedValueOnce(
      new FinanceFailure("rate-limited", 14400),
    );
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    const latest = [...s.states.values()][0]!.connections[0]!;
    expect(latest.lastResult).toMatchObject({ failed: 1, partial: true });
    expect(latest.nextSyncAt).toBe("2026-11-07T16:00:00.000Z");
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
    const calls = vi.mocked(s.connector.resources).mock.calls.length;
    await s.service.runDue(s.session);
    expect(s.connector.resources).toHaveBeenCalledTimes(calls);
  });
  it("describes a concrete possible duplicate in the preview without changing local records", async () => {
    const s = await setup();
    const local = await s.accounts.create(s.session, {
      nickname: "Manual",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    await s.ledger.create(s.session, {
      requestId: randomUUID(),
      details: {
        kind: "expense",
        amount: "42.10",
        currency: "BRL",
        accountId: local.id,
        destinationAccountId: null,
        date: "2026-11-01",
        destinationDate: null,
        description: "Compra sintética",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    });
    const { id } = await s.create(),
      preview = await s.service.preview(s.session, id);
    expect(preview.resources[0]!.estimated).toMatchObject({ review: 1 });
    expect(preview.issues[0]).toMatchObject({
      description: "Compra sintética",
      reason: "possible-duplicate",
    });
    expect((await s.ledger.query(s.session, {})).entries).toHaveLength(1);
  });
  it("canonicalizes equivalent exact cash decimals before replaying a source movement", async () => {
    const s = await setup(),
      first = resource();
    first.transactions[0]!.amount = "42.1";
    s.setResources([first]);
    const { id } = await s.confirm();
    expect((await s.ledger.query(s.session, {})).entries[0]!.amount).toBe(
      "42.10",
    );
    s.setResources([resource()]);
    expect(await s.service.sync(s.session, id)).toMatchObject({
      duplicates: 1,
      updated: 0,
      created: 0,
    });
  });
  it("distinguishes a conflicting manual revision from a possible duplicate in preview", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    const entry = (await s.ledger.query(s.session, {})).entries[0]!;
    await s.ledger.update(s.session, entry.id, {
      version: entry.version,
      details: {
        kind: entry.kind,
        amount: "43.00",
        currency: entry.currency,
        accountId: entry.accountId,
        destinationAccountId: null,
        date: entry.date,
        destinationDate: null,
        description: entry.description,
        payee: "",
        notes: "Manual",
        categoryId: null,
        tagIds: [],
        status: entry.status,
      },
    });
    const preview = await s.service.preview(s.session, id);
    expect(preview.issues[0]).toMatchObject({ reason: "manual-conflict" });
  });
});

describe("a whole bank, as it arrives", () => {
  const movement = (
    externalId: string,
    date: string,
    amount: string,
    extra: Partial<FinanceTransaction> = {},
  ): FinanceTransaction => ({
    ...resource().transactions[0]!,
    externalId,
    date,
    amount,
    description: `Movimento ${externalId}`,
    ...extra,
  });
  const position = (id: string, extra: Partial<FinanceResource> = {}) => ({
    ...resource(),
    externalId: `investments:${id}`,
    kind: "investment" as const,
    name: id,
    ticker: id,
    balance: "300.00",
    balanceAt: "2026-11-06",
    quantity: "8",
    transactions: [],
    ...extra,
  });
  const bank = (): FinanceResource[] => [
    {
      ...resource(),
      balance: "500.00",
      transactions: [
        movement("salary", "2026-10-05", "3000.00", {
          credit: true,
          category: "work",
        }),
        movement("market", "2026-10-06", "120.00", { category: "groceries" }),
        movement("coffee-1", "2026-10-07", "9.00", { description: "Café" }),
        movement("coffee-2", "2026-10-07", "9.00", { description: "Café" }),
        movement("paid", "2026-10-07", "800.00", {
          role: "invoice-payment",
          description: "Pagamento de fatura",
        }),
        movement("applied", "2026-10-08", "1000.00", { role: "investment" }),
        movement("redeemed", "2026-10-20", "200.00", {
          role: "investment",
          credit: true,
        }),
        movement("other-bank", "2026-10-21", "50.00", { role: "own-transfer" }),
      ],
    },
    {
      ...resource(),
      externalId: "cards:synthetic-card",
      kind: "card",
      name: "Cartão",
      balance: "390.00",
      creditLimit: "5000",
      terms: { closingDay: 1, dueDay: 8 },
      bills: [
        { dueMonth: "2026-10", closing: "2026-10-01", total: "800.0044" },
        { dueMonth: "2026-11", closing: "2026-11-01", total: "300.00" },
      ],
      transactions: [
        movement("c1", "2026-09-10", "800.00", { dueMonth: "2026-10" }),
        movement("c2", "2026-10-10", "300.00", { dueMonth: "2026-11" }),
        movement("card-paid-1", "2026-10-07", "800.00", {
          credit: true,
          role: "invoice-payment",
          dueMonth: "2026-11",
        }),
        // Paid from a bank that is not connected.
        movement("card-paid-2", "2026-11-05", "300.00", {
          credit: true,
          role: "invoice-payment",
          dueMonth: "2026-12",
        }),
        movement("c3", "2026-11-03", "90.00", {
          status: "pending",
          dueMonth: "2026-12",
        }),
        movement("c4", "2026-12-03", "40.00", {
          status: "pending",
          dueMonth: "2027-01",
          installments: 3,
          installmentNumber: 2,
        }),
      ],
    },
    position("ABCD3"),
    position("EFGH4"),
    position("SOLD3", { closed: true, quantity: "0", balance: "0" }),
  ];
  async function imported(institutionName = "Banco Sintético") {
    const s = await setup();
    s.setResources(bank());
    vi.mocked(s.connector.resources).mockImplementation(
      async (_id, product) => ({
        data: bank()
          .filter((r) => `${r.kind}s` === product)
          .map((r) => ({ ...r, transactions: [] })),
        nextCursor: null,
      }),
    );
    const { id } = await s.create(institutionName);
    const preview = await s.service.preview(s.session, id);
    const result = await s.service.confirm(s.session, id, {
      revision: preview.revision,
      selections: preview.resources.map((r) => ({
        externalId: r.externalId,
        localId: null,
        create: true,
      })),
    });
    const entries = async () =>
      new Map(
        (await s.ledger.query(s.session, {})).entries.map((e) => [
          e.origin.externalId!.split(":").at(-1)!,
          e,
        ]),
      );
    return { ...s, id, preview, result, entries };
  }
  it("offers the open positions as one choice and keeps them in one account", async () => {
    const s = await imported();
    expect(s.preview.resources.map((r) => [r.externalId, r.count])).toEqual([
      ["accounts:synthetic-account", 1],
      ["cards:synthetic-card", 1],
      ["investments", 2],
    ]);
    expect(s.preview.resources[2]!.balance).toBe("600.00");
    expect(
      (await s.accounts.list(s.session)).map((a) => [a.nickname, a.type]),
    ).toEqual([
      ["Banco Sintético · Conta Sintética", "checking"],
      ["Banco Sintético · Investimentos", "investment"],
    ]);
    expect(s.investments.importConnectedPosition).toHaveBeenCalledTimes(2);
    expect(s.investments.importConnectedQuote).toHaveBeenCalledWith(
      s.session,
      expect.objectContaining({ date: "2026-11-06", price: "37.5" }),
    );
  });
  it("registers the accounts and cards under the bank its name states", async () => {
    const s = await imported("Banco Inter S.A. Instituição Sintética");
    expect(
      (await s.accounts.list(s.session)).map((a) => a.institutionId),
    ).toEqual(["inter", "inter"]);
    expect((await s.cards.list(s.session))[0]!.institutionId).toBe("inter");
    const unknown = await imported();
    expect(
      (await unknown.accounts.list(unknown.session)).map(
        (a) => a.institutionId,
      ),
    ).toEqual([null, null]);
  });
  it.each([
    ["names the bank an earlier import left out", false, "inter"],
    ["keeps the missing bank of an account the person edited", true, null],
  ])("%s", async (_name, edited, institutionId) => {
    const s = await setup();
    const terms = { closingDay: 1, dueDay: 8 };
    s.setResources([
      resource(),
      {
        ...resource(),
        externalId: "cards:synthetic-card",
        kind: "card",
        name: "Cartão",
        transactions: [],
        terms,
      },
    ]);
    const details = {
      nickname: `Banco Inter S.A. · ${resource().name}`,
      institutionId: null,
      type: "checking" as const,
      currency: "BRL" as const,
      favorite: false,
    };
    const account = await s.accounts.create(s.session, details);
    if (edited)
      await s.accounts.update(s.session, account.id, account.version, details);
    const card = await s.cards.create(s.session, {
      nickname: "Banco Inter S.A. · Cartão",
      institutionId: null,
      last4: "1234",
      product: "Cartão",
      ...terms,
      creditLimit: "900.00",
      payAccountId: null,
      currency: "BRL",
    });
    const { id } = await s.create("Banco Inter S.A.");
    const preview = await s.service.preview(s.session, id);
    await s.service.confirm(s.session, id, {
      revision: preview.revision,
      selections: [
        {
          externalId: resource().externalId,
          localId: account.id,
          create: false,
        },
        { externalId: "cards:synthetic-card", localId: card.id, create: false },
      ],
    });
    expect((await s.accounts.get(s.session, account.id)).institutionId).toBe(
      institutionId,
    );
    expect(await s.cards.get(s.session, card.id)).toMatchObject({
      institutionId: "inter",
      last4: "1234",
      creditLimit: "900.00",
    });
  });
  it("dates a position without a day of its own by the provider's update or by the query", async () => {
    const s = await imported();
    const undated = (extra: Partial<FinanceResource>) => {
      const value = [
        position("ABCD3", { balanceAt: null, ...extra }),
        ...bank().filter((r) => r.kind !== "investment"),
      ];
      s.setResources(value);
      vi.mocked(s.connector.resources).mockImplementation(
        async (_id, product) => ({
          data: value
            .filter((r) => `${r.kind}s` === product)
            .map((r) => ({ ...r, transactions: [] })),
          nextCursor: null,
        }),
      );
    };
    undated({ providerUpdatedAt: "2026-11-05T01:00:00.000Z" });
    const result = await s.service.sync(s.session, s.id);
    // One in the morning in UTC is still the day before in Brazil.
    expect(s.investments.importConnectedPosition).toHaveBeenLastCalledWith(
      s.session,
      expect.objectContaining({ effectiveDate: "2026-11-04", quantity: "8" }),
      expect.stringContaining(":2026-11-04"),
    );
    expect(result.review).toBe(0);
    undated({ providerUpdatedAt: null });
    await s.service.sync(s.session, s.id);
    expect(s.investments.importConnectedPosition).toHaveBeenLastCalledWith(
      s.session,
      expect.objectContaining({ effectiveDate: now.slice(0, 10) }),
      expect.anything(),
    );
    undated({ quantity: null });
    expect((await s.service.sync(s.session, s.id)).review).toBe(1);
  });
  it("owes only the open invoice: paid ones are settled whichever bank paid them", async () => {
    const s = await imported();
    const card = (await s.cards.list(s.session))[0]!;
    expect(card.creditLimit).toBe("5000.00");
    const { invoices } = await s.cards.invoices(s.session, card.id);
    expect(
      invoices.map((i) => [i.cycle, i.status, i.total, i.outstanding]),
    ).toEqual([
      ["2027-01", "future", "40.00", "40.00"],
      ["2026-12", "open", "90.00", "90.00"],
      ["2026-11", "paid", "300.00", "0.00"],
      ["2026-10", "paid", "800.00", "0.00"],
    ]);
  });
  it("records each movement for what it is, already sorted, and matches the bank balance", async () => {
    const s = await imported();
    const entries = await s.entries();
    const labels = await s.ledger.labels(s.session);
    const category = (key: string) =>
      labels.find((l) => l.id === entries.get(key)!.categoryId)?.name ?? null;
    expect(category("salary")).toBe("Salário");
    expect(category("market")).toBe("Mercado");
    expect(category("coffee-1")).toBeNull();
    expect(entries.has("coffee-2")).toBe(true);
    expect(entries.get("paid")).toMatchObject({
      cardPayment: { cycle: "2026-10" },
    });
    const [checking, invested] = await s.accounts.list(s.session);
    expect(entries.get("applied")).toMatchObject({
      kind: "transfer",
      accountId: checking!.id,
      destinationAccountId: invested!.id,
    });
    expect(entries.get("redeemed")).toMatchObject({
      kind: "transfer",
      accountId: invested!.id,
      destinationAccountId: checking!.id,
    });
    expect(entries.get("other-bank")).toMatchObject({
      kind: "adjustment",
      direction: "out",
    });
    const summary = await s.balances.summary(s.session, checking!.id);
    expect(summary).toMatchObject({
      balance: "500.00",
      movementsBeforeReference: 0,
      reference: { date: "2026-10-05", amount: "-712.00" },
    });
    expect(s.result).toMatchObject({ review: 0, failed: 0, partial: false });
  });
  it("changes nothing when the same data comes again", async () => {
    const s = await imported();
    const before = [...(await s.entries()).values()];
    const cardId = (await s.cards.list(s.session))[0]!.id;
    const invoices = await s.cards.invoices(s.session, cardId);
    vi.mocked(s.investments.importConnectedPosition).mockResolvedValue(
      "duplicates",
    );
    expect(await s.service.sync(s.session, s.id)).toMatchObject({
      created: 0,
      updated: 0,
      review: 0,
      failed: 0,
    });
    expect([...(await s.entries()).values()]).toEqual(before);
    expect(await s.cards.invoices(s.session, cardId)).toEqual(invoices);
  });
  it("joins the two ends of a transfer between connected banks", async () => {
    const s = await imported();
    const other = await s.accounts.create(s.session, {
      nickname: "Outro banco",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    const line = {
      requestId: randomUUID(),
      externalId: "second:accounts:x:arrived",
      connectionId: "second",
      resourceId: "accounts:x",
      institutionId: "second",
      consultedAt: now,
      details: {
        kind: "adjustment" as const,
        direction: "in" as const,
        amount: "50.00",
        currency: "BRL" as const,
        accountId: other.id,
        destinationAccountId: null,
        date: "2026-10-22",
        destinationDate: null,
        description: "Pix recebido",
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted" as const,
      },
    };
    expect(await s.ledger.importConnected(s.session, [line])).toEqual([
      "created",
    ]);
    expect((await s.entries()).get("other-bank")).toMatchObject({
      kind: "transfer",
      destinationAccountId: other.id,
      destinationDate: "2026-10-22",
    });
    expect(await s.ledger.importConnected(s.session, [line])).toEqual([
      "duplicates",
    ]);
    expect(await s.service.sync(s.session, s.id)).toMatchObject({ review: 0 });
  });
  it("uses the person's own rules and categories before the bank's subject", async () => {
    const s = await setup();
    const label = await s.ledger.saveLabel(s.session, {
      name: "Mercado",
      type: "category",
      parentId: null,
    });
    const own = await s.ledger.saveLabel(s.session, {
      name: "Feira",
      type: "category",
      parentId: null,
    });
    // Someone who already has categories does not receive the ready-made ones.
    expect(await s.ledger.categoriesForImport(s.session)).toEqual({
      groceries: label.id,
    });
    expect(await s.ledger.labels(s.session)).toHaveLength(2);
    await s.ledger.saveRule(s.session, {
      name: "Feira",
      matchField: "description",
      matchType: "contains",
      matchValue: "sintética",
      accountId: null,
      setCategoryId: own.id,
      addTagIds: [],
      renameTo: null,
      active: true,
      priority: 1,
    });
    const line = resource();
    line.transactions[0]!.category = "groceries";
    s.setResources([line]);
    await s.confirm();
    expect((await s.ledger.query(s.session, {})).entries[0]!.categoryId).toBe(
      own.id,
    );
  });
  it("gives the subcategories once to who has the former set, and falls back to the group", async () => {
    const s = await setup();
    const save = (name: string, icon: string) =>
      s.ledger.saveLabel(s.session, {
        name,
        icon,
        type: "category",
        parentId: null,
      });
    const former = await save("Roupas e compras", "clothing");
    await save("Moradia", "home");
    const first = await s.ledger.categoriesForImport(s.session);
    const labels = await s.ledger.labels(s.session);
    const laptop = labels.find(({ name }) => name === "Eletrônicos")!;
    expect(labels.find(({ id }) => id === former.id)).toMatchObject({
      name: "Compras",
      icon: "shopping",
    });
    expect(laptop.parentId).toBe(former.id);
    expect(first).toMatchObject({
      shopping: former.id,
      "device-laptop": laptop.id,
    });
    await s.ledger.removeLabel(s.session, laptop.id, {
      version: laptop.version,
      replacementId: null,
    });
    expect(await s.ledger.categoriesForImport(s.session)).toMatchObject({
      "device-laptop": former.id,
    });
    expect(await s.ledger.labels(s.session)).toHaveLength(labels.length - 1);
  });
  it("sorts card purchases by the person's rule before the bank's subject", async () => {
    const s = await imported();
    const own = await s.ledger.saveLabel(s.session, {
      name: "Oficina caseira",
      type: "category",
      parentId: null,
    });
    await s.ledger.saveRule(s.session, {
      name: "Oficina",
      matchField: "description",
      matchType: "contains",
      matchValue: "parafuso",
      accountId: null,
      setCategoryId: own.id,
      addTagIds: [],
      renameTo: null,
      active: true,
      priority: 1,
    });
    s.setResources(
      bank().map((item) => ({
        ...item,
        transactions: [
          ...item.transactions,
          ...(item.kind === "card"
            ? ["Parafuso sintético", "Sofá sintético"].map((description, at) =>
                movement(`new-${at}`, "2026-11-04", "10.00", {
                  description,
                  dueMonth: "2026-12",
                  category: "sofa",
                  categoryHint: "17030000",
                }),
              )
            : []),
        ],
      })),
    );
    await s.service.sync(s.session, s.id);
    const [card] = await s.cards.list(s.session);
    const charges = await s.cards.getCharges(s.session, card!.id);
    const categoryOf = (text: string) =>
      charges.find(({ description }) => description === text)!.categoryId;
    const labels = await s.ledger.labels(s.session);
    expect(categoryOf("Parafuso sintético")).toBe(own.id);
    expect(categoryOf("Sofá sintético")).toBe(
      labels.find(({ name }) => name === "Artigos para casa")!.id,
    );
  });
  it("moves what nobody touched when the bank's subject changes, and only then", async () => {
    const s = await setup();
    const line = resource();
    const [untouched] = line.transactions;
    Object.assign(untouched!, { categoryHint: "17000000", category: "home" });
    line.transactions.push({
      ...untouched!,
      externalId: "chosen-tx",
      description: "Outra compra sintética",
    });
    s.setResources([line]);
    const { id } = await s.confirm();
    const byName = async (name: string) =>
      (await s.ledger.labels(s.session)).find((item) => item.name === name)!.id;
    const read = async () =>
      Object.fromEntries(
        (await s.ledger.query(s.session, {})).entries.map((entry) => [
          entry.description,
          entry,
        ]),
      );
    const chosen = (await read())["Outra compra sintética"]!;
    const pets = await byName("Pets");
    await s.ledger.update(s.session, chosen.id, {
      version: chosen.version,
      details: {
        kind: chosen.kind,
        amount: chosen.amount,
        currency: chosen.currency,
        accountId: chosen.accountId,
        destinationAccountId: null,
        date: chosen.date,
        destinationDate: null,
        description: chosen.description,
        payee: "",
        notes: "",
        categoryId: pets,
        tagIds: [],
        status: chosen.status,
      },
    });
    for (const item of line.transactions)
      Object.assign(item, {
        categoryHint: "08020000",
        category: "device-laptop",
      });
    s.setResources([line]);
    await s.service.sync(s.session, id);
    const after = await read();
    expect(after["Compra sintética"]).toMatchObject({
      categoryId: await byName("Eletrônicos"),
      origin: { bankCategory: "08020000" },
    });
    expect(after["Outra compra sintética"]!.categoryId).toBe(pets);
  });
  it("keeps the name, the method and the bank's text, and knows the line from a file", async () => {
    const s = await setup();
    const line = resource();
    Object.assign(line.transactions[0]!, {
      description: "Ana Souza",
      payee: "Ana Souza",
      statement: "Transferência enviada pelo Pix|Ana Souza",
      method: "pix",
    });
    s.setResources([line]);
    await s.confirm();
    const [entry] = (await s.ledger.query(s.session, {})).entries;
    expect(entry).toMatchObject({
      description: "Ana Souza",
      payee: "Ana Souza",
      origin: {
        method: "pix",
        original: { description: "Transferência enviada pelo Pix|Ana Souza" },
      },
    });
    // The same line under the bank's text, as a statement file writes it.
    const known = line.transactions[0]!;
    const other = { ...known, externalId: "elsewhere" };
    for (const description of [known.description, known.statement!])
      expect(
        await s.ledger.inspectConnected(s.session, [
          { ...other, statement: undefined, description },
        ]),
      ).toEqual({ elsewhere: "review" });
  });
  it("encrypts limits and invoice totals like every other value", async () => {
    const s = await imported();
    const connection = [...s.states.values()][0]!.connections[0]!;
    const stored = splitFinanceConnection(connection);
    const { values, ...metadata } = stored;
    expect(JSON.stringify(metadata)).not.toMatch(/800\.0044|"5000"/u);
    expect(Object.values(values)).toEqual(
      expect.arrayContaining(["800.0044", "5000"]),
    );
    expect(joinFinanceConnection(stored)).toEqual(connection);
  });
});
