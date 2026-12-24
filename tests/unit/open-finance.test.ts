import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { Ledger } from "@/modules/transactions/application/ledger";
import { Cards, type CardsState } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import { OpenFinance } from "@/modules/open-finance/application";
import {
  FinanceFailure,
  type FinanceRepository,
  type FinanceResource,
  type FinanceState,
  type OpenFinanceConnector,
} from "@/modules/open-finance/ports";
import { openFinanceConfiguration } from "@/bootstrap/open-finance-config";
import { financeReferenceId } from "@/bootstrap/open-finance";
import {
  splitFinanceConnection,
  joinFinanceConnection,
} from "@/adapters/postgres/open-finance";
import { MemoryState, memoryRepository } from "./memory-state";
const now = "2026-11-07T12:00:00.000Z";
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
  const cardState = new MemoryState<CardsState>({
    cards: [],
    charges: [],
    obligations: [],
  });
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
  let status: "authorised" | "pending" | "revoked" = "authorised";
  const externalId = randomUUID();
  const connector: OpenFinanceConnector = {
    id: "open-finance",
    provider: "polp",
    linkage: "consent",
    mode: "sandbox",
    configured: true,
    status: async () => ({ available: true }),
    institutions: vi.fn(async () => ({
      data: [
        {
          id: "synthetic-bank",
          name: "Banco Sintético",
          type: "personal" as const,
          products: ["accounts", "cards", "investments"] as (
            "accounts" | "cards" | "investments"
          )[],
        },
      ],
      nextCursor: null,
    })),
    createConsent: vi.fn(async () => ({
      externalId,
      institutionId: "synthetic-bank",
      status,
      partial: false,
      awaitingResources: false,
    })),
    findConsent: vi.fn(async () => null),
    consent: vi.fn(async () => ({
      externalId,
      institutionId: "synthetic-bank",
      status,
      partial: false,
      awaitingResources: false,
    })),
    resources: vi.fn(async () => ({
      data: structuredClone(resources).map((r) => ({ ...r, transactions: [] })),
      nextCursor: null,
    })),
    transactions: vi.fn(async (r) => ({
      data: structuredClone(
        resources.find((v) => v.externalId === r.externalId)!.transactions,
      ),
      nextCursor: null,
    })),
    revoke: vi.fn(async () => {
      status = "revoked";
    }),
  };
  const investments = {
    assets: vi.fn(async () => []),
    createAsset: vi.fn(async () => ({ id: randomUUID() })),
    importConnectedPosition: vi.fn(async () => "created"),
  } as unknown as Investments;
  const service = new OpenFinance(
    workspace,
    repository,
    connector,
    { accounts, ledger, cards, investments },
    { id: randomUUID, now: () => now, referenceId: financeReferenceId },
  );
  const create = () =>
    service.create(session, {
      institutionId: "synthetic-bank",
      products: ["accounts"],
      cpf: "12345678900",
      acceptedTerms: true,
    });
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
    investments,
    states,
    workspace,
    repository,
    setResources: (value: FinanceResource[]) => {
      resources = value;
    },
    setStatus: (value: typeof status) => {
      status = value;
    },
  };
}
const failure = (code: string) => expect.objectContaining({ code });
describe("Open Finance configuration", () => {
  it("uses sandbox independently of NODE_ENV and never borrows production credentials", () => {
    expect(
      openFinanceConfiguration({
        NODE_ENV: "production",
        VINTILHA_HOMOLOGATION: "true",
        POLP_PRODUCTION_CLIENT_ID: "real-unused",
        POLP_PRODUCTION_CLIENT_SECRET: "real-unused",
        OPEN_FINANCE_PROVIDER: "polp",
      }),
    ).toEqual({
      provider: "polp",
      mode: "sandbox",
      clientId: null,
      clientSecret: null,
      returnUrl: null,
    });
    expect(
      openFinanceConfiguration({
        OPEN_FINANCE_PROVIDER: "polp",
        POLP_MODE: "sandbox",
        POLP_SANDBOX_CLIENT_ID: "synthetic",
      }),
    ).toMatchObject({
      mode: "sandbox",
      clientId: "synthetic",
      clientSecret: null,
    });
  });
  it("reads only the production credentials in production", () => {
    expect(
      openFinanceConfiguration({
        OPEN_FINANCE_PROVIDER: "polp",
        APP_URL: "https://vintilha.example",
        POLP_MODE: "production",
        POLP_SANDBOX_CLIENT_ID: "sandbox-unused",
        POLP_SANDBOX_CLIENT_SECRET: "sandbox-unused",
        POLP_PRODUCTION_CLIENT_ID: "synthetic",
      }),
    ).toEqual({
      provider: "polp",
      mode: "production",
      clientId: "synthetic",
      clientSecret: null,
      returnUrl: "https://vintilha.example/app/connections",
    });
  });
  it("stays off, without credentials, until a provider is chosen", () => {
    expect(
      openFinanceConfiguration({
        OPEN_FINANCE_PROVIDER: "",
        POLP_MODE: "production",
        POLP_PRODUCTION_CLIENT_ID: "unused",
        POLP_PRODUCTION_CLIENT_SECRET: "unused",
      }),
    ).toEqual({
      provider: null,
      mode: "production",
      clientId: null,
      clientSecret: null,
    });
    expect(() =>
      openFinanceConfiguration({ OPEN_FINANCE_PROVIDER: "other" }),
    ).toThrow("Invalid configuration: OPEN_FINANCE_PROVIDER");
  });
  const itemA = "a1000000-0000-4000-a000-000000000001",
    itemB = "a1000000-0000-4000-a000-000000000002";
  const pluggy = {
    NODE_ENV: "production",
    OPEN_FINANCE_PROVIDER: "pluggy",
    PLUGGY_CLIENT_ID: "synthetic-id",
    PLUGGY_CLIENT_SECRET: "synthetic-secret",
    PLUGGY_OWNER_EMAIL: " Dona@Example.test ",
    PLUGGY_ITEMS: `Banco Azul:${itemA}, Itaú: Conta:${itemB}`,
  };
  it("reads the named Pluggy items and the owner", () => {
    expect(openFinanceConfiguration(pluggy)).toEqual({
      provider: "pluggy",
      mode: "production",
      clientId: "synthetic-id",
      clientSecret: "synthetic-secret",
      ownerEmail: "dona@example.test",
      items: [
        { id: itemA, name: "Banco Azul" },
        { id: itemB, name: "Itaú: Conta" },
      ],
    });
  });
  it.each([itemA, "Banco:not-an-id", `A:${itemA},B:${itemA}`])(
    "rejects the malformed item list %s without echoing it",
    (PLUGGY_ITEMS) => {
      expect(() =>
        openFinanceConfiguration({ ...pluggy, PLUGGY_ITEMS }),
      ).toThrow("Invalid configuration: PLUGGY_ITEMS");
    },
  );
  it.each([
    { NODE_ENV: "development" },
    { VINTILHA_HOMOLOGATION: "true", VINTILHA_SYNTHETIC_DATABASE: "true" },
  ])("refuses Pluggy, which has real data only, in %j", (extra) => {
    expect(() => openFinanceConfiguration({ ...pluggy, ...extra })).toThrow(
      "Invalid configuration: OPEN_FINANCE_PROVIDER",
    );
  });
  it.each(["other", "", "SANDBOX", "https://evil.invalid"])(
    "rejects %s with a sanitized configuration error",
    (mode) => {
      expect(() =>
        openFinanceConfiguration({
          OPEN_FINANCE_PROVIDER: "polp",
          POLP_MODE: mode,
          POLP_PRODUCTION_CLIENT_SECRET: "secret-do-not-leak",
        }),
      ).toThrow("Invalid configuration: POLP_MODE");
    },
  );
});
describe("consent, preview and application import", () => {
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
    expect(JSON.stringify([...s.states.values()])).not.toContain("12345678900");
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
  it("rejects another tenant's consent and another tenant's local account before any import", async () => {
    const s = await setup(),
      { id } = await s.create();
    for (const method of ["preview", "refresh", "sync", "revoke"] as const)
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
  it("requires initial confirmation, a current revision, explicit terms, and valid selections", async () => {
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
    await expect(
      s.service.create(s.session, {
        institutionId: "synthetic-bank",
        products: ["accounts"],
        cpf: "12345678900",
        acceptedTerms: false,
      }),
    ).rejects.toEqual(failure("invalid"));
    s.setStatus("pending");
    await expect(s.service.preview(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
  });
  it("revocation failures retain operational retry state, history and block sync", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    vi.mocked(s.connector.revoke).mockRejectedValueOnce(
      new FinanceFailure("network"),
    );
    await expect(s.service.revoke(s.session, id)).rejects.toEqual(
      failure("serviceUnavailable"),
    );
    expect((await s.service.overview(s.session)).connections[0]).toMatchObject({
      revokePending: true,
      status: "authorised",
    });
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    await s.service.revoke(s.session, id);
    expect((await s.service.overview(s.session)).connections[0]!.status).toBe(
      "revoked",
    );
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
  it("retains an ambiguous consent creation and recovers by local reference without repeating POST", async () => {
    const s = await setup();
    vi.mocked(s.connector.createConsent).mockRejectedValueOnce(
      new FinanceFailure("network"),
    );
    await expect(s.create()).rejects.toEqual(failure("serviceUnavailable"));
    const pending = (await s.service.overview(s.session)).connections[0]!;
    expect(pending.status).toBe("pending");
    vi.mocked(s.connector.findConsent).mockResolvedValue({
      externalId: "recovered",
      institutionId: "synthetic-bank",
      status: "authorised",
      partial: false,
      awaitingResources: false,
    });
    expect(await s.service.refresh(s.session, pending.id)).toMatchObject({
      status: "authorised",
    });
    expect(s.connector.findConsent).toHaveBeenCalledWith(pending.id);
    expect(await s.create()).toEqual({
      id: pending.id,
      status: "authorised",
      authorizationUrl: null,
    });
    expect(s.connector.createConsent).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...s.states.values()])).not.toContain("12345678900");
  });
  it("hands the bank link to the person without storing it, and renews an unused one in the same record", async () => {
    const s = await setup();
    const consent = {
      externalId: "bank-consent",
      institutionId: "synthetic-bank",
      status: "pending" as const,
      partial: false,
      awaitingResources: false,
    };
    vi.mocked(s.connector.createConsent)
      .mockResolvedValueOnce({
        ...consent,
        authorizationUrl: "https://bank.invalid/c/first",
      })
      .mockResolvedValueOnce({
        ...consent,
        authorizationUrl: "https://bank.invalid/c/second",
      });
    const first = await s.create();
    expect(first.authorizationUrl).toBe("https://bank.invalid/c/first");
    expect(JSON.stringify([...s.states.values()])).not.toContain(
      "bank.invalid",
    );
    expect(await s.create()).toEqual({
      ...first,
      authorizationUrl: "https://bank.invalid/c/second",
    });
    expect((await s.service.overview(s.session)).connections).toHaveLength(1);
  });
  it("tells an active authorization elsewhere apart from an outage and leaves no pending record", async () => {
    const s = await setup();
    vi.mocked(s.connector.createConsent).mockRejectedValueOnce(
      new FinanceFailure("consent-conflict"),
    );
    await expect(s.create()).rejects.toEqual(failure("conflict"));
    expect((await s.service.overview(s.session)).connections[0]).toMatchObject({
      status: "rejected",
    });
  });
  it("reconnects a revoked bank through a new preview without duplicating its history", async () => {
    const s = await setup(),
      { id, body } = await s.confirm();
    const before = (await s.ledger.query(s.session, {})).entries;
    await s.service.revoke(s.session, id);
    s.setStatus("authorised");
    expect(await s.create()).toMatchObject({ id, status: "authorised" });
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("conflict"),
    );
    const { revision } = await s.service.preview(s.session, id);
    await s.service.confirm(s.session, id, { ...body, revision });
    expect((await s.ledger.query(s.session, {})).entries).toEqual(before);
    expect(await s.accounts.list(s.session)).toHaveLength(1);
  });
  it("keeps connections of another provider out of reach until it is chosen again", async () => {
    const s = await setup(),
      { id } = await s.confirm();
    Object.assign(s.connector, { provider: "pluggy" });
    expect((await s.service.overview(s.session)).connections).toEqual([]);
    await expect(s.service.sync(s.session, id)).rejects.toEqual(
      failure("notFound"),
    );
    vi.mocked(s.connector.consent).mockClear();
    await s.service.runDue(s.session);
    expect(s.connector.consent).not.toHaveBeenCalled();
    Object.assign(s.connector, { provider: "polp" });
    expect((await s.service.overview(s.session)).connections).toHaveLength(1);
  });
  it("links a bank without CPF, refuses one that is sent, and shows it to its owner only", async () => {
    const s = await setup();
    Object.assign(s.connector, { linkage: "linked" });
    const owner = await s.workspace.authorize(s.session, "accounts:read");
    const service = new OpenFinance(
      s.workspace,
      s.repository,
      s.connector,
      {
        accounts: s.accounts,
        ledger: s.ledger,
        cards: s.cards,
        investments: s.investments,
      },
      { id: randomUUID, now: () => now, referenceId: financeReferenceId },
      async (context) => context.actorId === owner.actorId,
    );
    const input = {
      institutionId: "synthetic-bank",
      products: ["accounts"],
      acceptedTerms: true,
    };
    await expect(
      service.create(s.session, { ...input, cpf: "12345678900" }),
    ).rejects.toEqual(failure("invalid"));
    await expect(service.create(s.other, input)).rejects.toEqual(
      failure("forbidden"),
    );
    expect(await service.overview(s.other)).toMatchObject({
      configured: false,
      institutions: [],
      connections: [],
    });
    expect(await service.create(s.session, input)).toMatchObject({
      status: "authorised",
    });
    expect(await service.overview(s.session)).toMatchObject({
      configured: true,
      linkage: "linked",
    });
  });
  it("leaves no record when linking fails before reading the bank", async () => {
    const s = await setup();
    Object.assign(s.connector, { linkage: "linked" });
    vi.mocked(s.connector.createConsent).mockRejectedValueOnce(
      new FinanceFailure("network"),
    );
    await expect(
      s.service.create(s.session, {
        institutionId: "synthetic-bank",
        products: ["accounts"],
        acceptedTerms: true,
      }),
    ).rejects.toEqual(failure("serviceUnavailable"));
    expect((await s.service.overview(s.session)).connections).toEqual([]);
  });
  it("does not silently reuse a consent for a different set of requested products", async () => {
    const s = await setup();
    await s.create();
    await expect(
      s.service.create(s.session, {
        institutionId: "synthetic-bank",
        products: ["cards"],
        cpf: "12345678900",
        acceptedTerms: true,
      }),
    ).rejects.toEqual(failure("conflict"));
    expect(s.connector.createConsent).toHaveBeenCalledTimes(1);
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
