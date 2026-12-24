import { beforeEach, describe, expect, it, vi } from "vitest";
import { PluggyOpenFinanceConnector } from "@/adapters/connectors/pluggy-open-finance";
import type { FinanceResource } from "@/modules/open-finance/ports";

const item = "a1000000-0000-4000-a000-000000000001";
const account = "b1000000-0000-4000-a000-000000000001";
/** Raw JSON text, so exact figures reach the adapter as the provider writes them. */
type Reply = string | { status: number; retryAfter?: string };
let replies: Record<string, Reply[]>;
let calls: { path: string; init: RequestInit }[];
const transport = vi.fn(async (input: unknown, init: RequestInit = {}) => {
  const url = new URL(String(input));
  expect(url.origin).toBe("https://api.pluggy.ai");
  const path = url.pathname + url.search;
  calls.push({ path, init });
  const queue = replies[path];
  const reply = queue && (queue.length > 1 ? queue.shift()! : queue[0]);
  if (reply === undefined) return new Response("{}", { status: 404 });
  return typeof reply === "string"
    ? new Response(reply)
    : new Response('{"message":"secret-detail"}', {
        status: reply.status,
        headers: reply.retryAfter ? { "Retry-After": reply.retryAfter } : {},
      });
});
const create = (extra = {}) =>
  new PluggyOpenFinanceConnector(
    {
      clientId: "synthetic-id",
      clientSecret: "synthetic-secret",
      ownerEmail: "dona@example.test",
      items: [{ id: item, name: "Banco Sintético" }],
      ...extra,
    },
    transport as unknown as typeof fetch,
  );
const resource = (externalId: string) =>
  ({ externalId, currency: "BRL" }) as FinanceResource;
const transactions = `/v2/transactions?accountId=${account}`;
const row = (fields: string) =>
  `{"id":"tx","accountId":"${account}","description":"Compra sintética","currencyCode":"BRL","date":"2026-11-01T00:00:00.000Z","status":"POSTED",${fields}}`;
const list = (...rows: string[]) =>
  `{"results":[${rows.join(",")}],"next":null}`;
beforeEach(() => {
  calls = [];
  replies = { "/auth": ['{"apiKey":"synthetic-key"}'] };
  transport.mockClear();
});

describe("Pluggy personal connector", () => {
  it("lists the configured banks without calling the provider", async () => {
    expect((await create().institutions()).data).toEqual([
      {
        id: item,
        name: "Banco Sintético",
        type: "personal",
        products: ["accounts", "cards", "investments"],
      },
    ]);
    expect(transport).not.toHaveBeenCalled();
  });
  it.each([
    { clientId: null },
    { clientSecret: null },
    { ownerEmail: null },
    { items: [] },
  ])("stays unconfigured and silent with %j", async (missing) => {
    const connector = create(missing);
    expect(await connector.status()).toEqual({
      available: false,
      reason: "not-configured",
    });
    await expect(connector.consent(item)).rejects.toBeDefined();
    expect(transport).not.toHaveBeenCalled();
  });
  it("reuses one access key, renews a refused one once and never loops", async () => {
    const connector = create();
    replies[`/items/${item}`] = [`{"id":"${item}","status":"UPDATED"}`];
    await connector.consent(item);
    await connector.consent(item);
    const auths = () => calls.filter((c) => c.path === "/auth").length;
    expect(auths()).toBe(1);
    expect(new Headers(calls[1]!.init.headers).get("x-api-key")).toBe(
      "synthetic-key",
    );
    replies[`/items/${item}`] = [{ status: 401 }];
    await expect(connector.consent(item)).rejects.toMatchObject({
      code: "authentication",
    });
    expect(auths()).toBe(2);
  });
  it("never asks for an item outside the configuration", async () => {
    const other = "a1000000-0000-4000-a000-000000000009";
    await expect(create().consent(other)).rejects.toMatchObject({
      code: "not-found",
    });
    await expect(create().resources(other, "accounts")).rejects.toMatchObject({
      code: "not-found",
    });
    expect(transport).not.toHaveBeenCalled();
  });
  it.each([
    ['"status":"UPDATED","executionStatus":"SUCCESS"', "authorised", false],
    [
      '"status":"UPDATED","executionStatus":"PARTIAL_SUCCESS"',
      "authorised",
      true,
    ],
    ['"status":"OUTDATED","executionStatus":"ERROR"', "authorised", true],
    ['"status":"LOGIN_ERROR"', "expired", false],
    ['"status":"WAITING_USER_ACTION"', "pending", false],
  ])("reads the state %s", async (fields, status, partial) => {
    replies[`/items/${item}`] = [`{"id":"${item}",${fields}}`];
    expect(await create().consent(item)).toEqual({
      externalId: item,
      institutionId: item,
      status,
      partial,
      awaitingResources: false,
    });
  });
  it("falls back to the documented account reading when the item itself is not readable", async () => {
    replies[`/items/${item}`] = [{ status: 403 }];
    replies[`/accounts?itemId=${item}&type=BANK&page=1`] = [
      '{"results":[],"totalPages":0}',
    ];
    expect(await create().consent(item)).toMatchObject({
      status: "authorised",
    });
  });
  it("separates accounts from cards, follows pages and keeps exact balances without personal data", async () => {
    replies[`/accounts?itemId=${item}&type=BANK&page=1`] = [
      `{"results":[{"id":"${account}","itemId":"${item}","type":"BANK","name":"Conta","number":"00012-3","owner":"private-owner","taxNumber":"private-document","balance":900719925474.99,"currencyCode":"BRL","updatedAt":"2026-11-01T12:00:00.000Z"}],"totalPages":2}`,
    ];
    const page = await create().resources(item, "accounts");
    expect(page.nextCursor).toBe("2");
    expect(page.data[0]).toMatchObject({
      externalId: `accounts:${account}`,
      kind: "account",
      balance: "900719925474.99",
      partial: false,
    });
    expect(JSON.stringify(page)).not.toMatch(/private|00012/u);
  });
  it("rejects an account of another item", async () => {
    replies[`/accounts?itemId=${item}&type=BANK&page=1`] = [
      `{"results":[{"id":"${account}","itemId":"foreign","type":"BANK"}],"totalPages":1}`,
    ];
    await expect(create().resources(item, "accounts")).rejects.toMatchObject({
      code: "invalid-response",
    });
  });
  it("reads account movements with positive exact amounts and the Brazilian day", async () => {
    replies[transactions] = [
      list(
        row('"amount":-212.45,"type":"DEBIT"'),
        row(
          '"id":"late","date":"2026-11-02T01:30:00.000Z","amount":10.10,"type":"CREDIT","status":"PENDING"',
        ),
      ),
    ];
    const { data } = await create().transactions(
      resource(`accounts:${account}`),
    );
    expect(data[0]).toMatchObject({
      amount: "212.45",
      credit: false,
      date: "2026-11-01",
      status: "posted",
      review: false,
    });
    expect(data[1]).toMatchObject({
      amount: "10.1",
      credit: true,
      date: "2026-11-01",
      status: "pending",
    });
  });
  it.each([
    '"categoryId":"04000000"',
    '"categoryId":"05100000"',
    '"operationType":"PAGAMENTO_FATURA"',
    '"operationType":"RESGATE_APLIC_FINANCEIRA"',
    '"paymentData":{"payer":{"documentNumber":{"value":"111.222.333-44"}},"receiver":{"documentNumber":{"value":"11122233344"}}}',
  ])("leaves money that only changed place for review: %s", async (fields) => {
    replies[transactions] = [
      list(row(`"amount":-50,"type":"DEBIT",${fields}`)),
    ];
    const { data } = await create().transactions(
      resource(`accounts:${account}`),
    );
    expect(data[0]!.review).toBe(true);
    expect(JSON.stringify(data)).not.toContain("111");
  });
  it("takes a card's direction from the sign and never turns a bill payment into a refund", async () => {
    replies[transactions] = [
      list(
        row('"amount":159.2,"type":"CREDIT"'),
        row('"id":"payment","amount":-500,"type":"DEBIT"'),
        row(
          '"id":"refund","amount":-20,"type":"CREDIT","operationType":"ESTORNO"',
        ),
        row(
          '"id":"abroad","amount":10,"amountInAccountCurrency":54.32,"currencyCode":"USD","type":"DEBIT"',
        ),
      ),
    ];
    const { data } = await create().transactions(resource(`cards:${account}`));
    expect(
      data.map(({ amount, credit, review, currency }) => [
        amount,
        credit,
        review,
        currency,
      ]),
    ).toEqual([
      ["159.2", false, false, "BRL"],
      ["500", true, true, "BRL"],
      ["20", true, false, "BRL"],
      ["54.32", false, false, "BRL"],
    ]);
    expect(data[0]).toMatchObject({ cycle: null, cycleFromDate: true });
  });
  it("keeps installments whose bill cannot be told for review", async () => {
    const meta = (number: number, purchase: string) =>
      `"amount":30,"type":"DEBIT","creditCardMetadata":{"installmentNumber":${number},"totalInstallments":3,"purchaseDate":"${purchase}"}`;
    replies[transactions] = [
      list(
        row(meta(1, "2026-11-01T00:00:00.000Z")),
        row(meta(2, "2026-10-01T00:00:00.000Z")),
        row(meta(2, "2026-11-01T00:00:00.000Z")),
      ),
    ];
    const { data } = await create().transactions(resource(`cards:${account}`));
    expect(
      data.map((t) => [t.installments, t.installmentNumber, t.review]),
    ).toEqual([
      [3, 1, false],
      [3, 2, false],
      [1, null, true],
    ]);
  });
  it("follows only a cursor of the same account", async () => {
    const next = `?accountId=${account}&after=opaque%3D`;
    replies[transactions] = [`{"results":[],"next":"${next}"}`];
    replies[`/v2/transactions${next}`] = [list()];
    const connector = create(),
      target = resource(`accounts:${account}`);
    const first = await connector.transactions(target);
    expect(first.nextCursor).toBe(next);
    expect((await connector.transactions(target, next)).nextCursor).toBeNull();
    for (const bad of [
      "https://evil.invalid/",
      "?accountId=other&after=x",
      "/../auth",
    ]) {
      replies[transactions] = [JSON.stringify({ results: [], next: bad })];
      await expect(connector.transactions(target)).rejects.toMatchObject({
        code: "invalid-response",
      });
    }
  });
  it("reads positions and operations without inventing missing costs", async () => {
    replies[`/v2/investments?itemId=${item}`] = [
      `{"results":[{"id":"stock","itemId":"${item}","name":"Ação sintética","code":"ABCD3","type":"EQUITY","subtype":"STOCK","currencyCode":"BRL","quantity":10.12345678,"value":12.5,"balance":126.54,"date":"2026-11-01T00:00:00.000Z"},{"id":"cdb","name":"CDB","code":"CDB123","type":"FIXED_INCOME","currencyCode":"BRL","balance":1000}],"next":null}`,
    ];
    replies["/v2/investments/stock/transactions"] = [
      '{"results":[{"id":"buy","type":"BUY","quantity":10,"value":12.5,"amount":125,"tradeDate":"2026-10-01T00:00:00.000Z","expenses":{"brokerageFee":1.1,"other":null,"incomeTax":0.2}},{"id":"sell","type":"SELL","quantity":1,"value":13,"amount":13,"date":"2026-10-02T00:00:00.000Z","expenses":null}],"next":null}',
    ];
    const connector = create();
    const positions = (await connector.resources(item, "investments")).data;
    expect(positions).toMatchObject([
      {
        externalId: "investments:stock",
        ticker: "ABCD3",
        assetClass: "stock",
        quantity: "10.12345678",
        balanceAt: "2026-11-01",
        partial: false,
      },
      {
        ticker: null,
        assetClass: "fixed-income",
        quantity: null,
        partial: true,
      },
    ]);
    const { data } = await connector.transactions(positions[0]!);
    expect(data).toMatchObject([
      { review: false, investment: { type: "buy", costs: "1.3" } },
      { review: true, investment: { type: "sell", costs: null } },
    ]);
  });
  it("reports failures by kind, with the wait, and without the provider's message", async () => {
    replies[`/items/${item}`] = [{ status: 429, retryAfter: "60" }];
    const failure = await create()
      .consent(item)
      .catch((error: unknown) => error);
    expect(failure).toMatchObject({
      code: "rate-limited",
      retryAfterSeconds: 60,
    });
    expect(String(failure)).not.toContain("secret");
  });
  it("disconnects locally without touching the provider", async () => {
    await create().revoke();
    expect(transport).not.toHaveBeenCalled();
  });
});
