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
const create = (testOnly = false) =>
  new PluggyOpenFinanceConnector(
    { clientId: "synthetic-id", clientSecret: "synthetic-secret" },
    { testOnly },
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
  it("checks the pair by signing in with it, and reads nothing else", async () => {
    await create().verify();
    expect(calls.map(({ path }) => path)).toEqual(["/auth"]);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      clientId: "synthetic-id",
      clientSecret: "synthetic-secret",
    });
  });
  it.each([400, 401, 403, 404])(
    "takes a sign-in answered with %i as a pair that is not good",
    async (status) => {
      replies["/auth"] = [{ status }];
      await expect(create().verify()).rejects.toMatchObject({
        code: "authentication",
      });
    },
  );
  it("does not blame the keys when Pluggy is out", async () => {
    replies["/auth"] = [{ status: 500 }];
    await expect(create().verify()).rejects.toMatchObject({
      code: "provider-unavailable",
    });
  });
  it.each([
    ['"connector":{"isSandbox":true}', null],
    ['"connector":{"isSandbox":false}', "test-only"],
    ['"connector":null', "test-only"],
  ])("where only test banks come in, %s gives %s", async (fields, code) => {
    replies[`/items/${item}`] = [
      `{"id":"${item}","status":"UPDATED",${fields}}`,
    ];
    const read = create(true).consent(item);
    if (code) await expect(read).rejects.toMatchObject({ code });
    else expect(await read).toMatchObject({ status: "authorised" });
  });
  it("refuses a bank it cannot tell from a real one, where only test banks come in", async () => {
    replies[`/items/${item}`] = [{ status: 403 }];
    await expect(create(true).consent(item)).rejects.toMatchObject({
      code: "test-only",
    });
    expect(calls.some(({ path }) => path.startsWith("/accounts"))).toBe(false);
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
  it("sends nothing for what is not an identifier", async () => {
    await expect(create().consent("../items")).rejects.toMatchObject({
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
      amount: "10.10",
      credit: true,
      date: "2026-11-01",
      status: "pending",
    });
  });
  it.each([
    ['"categoryId":"04000000"', "own-transfer"],
    ['"categoryId":"05100000"', "invoice-payment"],
    ['"operationType":"PAGAMENTO_FATURA"', "invoice-payment"],
    // Banks also send the invoice as a plain transfer.
    [
      '"categoryId":"05000000","operationType":"OUTROS","description":"Pagamento de fatura"',
      "invoice-payment",
    ],
    ['"categoryId":"03000000","operationType":"OUTROS"', "investment"],
    [
      '"categoryId":"08000000","operationType":"RESGATE_APLIC_FINANCEIRA"',
      "investment",
    ],
    // A broker elsewhere is not the investment account of this bank.
    ['"categoryId":"03000000","operationType":"PIX"', "own-transfer"],
    [
      '"paymentData":{"payer":{"documentNumber":{"value":"111.222.333-44"}},"receiver":{"documentNumber":{"value":"11122233344"}}}',
      "own-transfer",
    ],
    ['"categoryId":"05000000","operationType":"PIX"', undefined],
  ])("names money that only changes place: %s", async (fields, role) => {
    replies[transactions] = [
      list(row(`"amount":-50,"type":"DEBIT",${fields}`)),
    ];
    const { data } = await create().transactions(
      resource(`accounts:${account}`),
    );
    expect(data[0]).toMatchObject({ review: false, category: null });
    expect(data[0]!.role).toBe(role);
    expect(JSON.stringify(data)).not.toContain("111");
  });
  it("tells the person, the method and the bank's text apart", async () => {
    const pix = (id: string, description: string, extra = "") =>
      `{"id":"${id}","accountId":"${account}","description":"${description}","currencyCode":"BRL","date":"2026-11-01T00:00:00.000Z","status":"POSTED","amount":-10,"type":"DEBIT","operationType":"PIX"${extra}}`;
    const to = (name: string) =>
      `,"paymentData":{"paymentMethod":"PIX","receiver":{"name":"${name}"}}`;
    replies[transactions] = [
      list(
        pix("text", "Transferência enviada pelo Pix|Ana Souza"),
        pix("dated", "Pix - Enviado 01/11 10:30 ANA SOUZA"),
        pix("coded", "Pix - Recebido 01/11 10:30 123 ANA SOUZA"),
        pix("field", "Transferência enviada", to("Bruno Lima")),
        pix("both", "Texto do banco", to("Bruno Lima")),
        pix("nobody", "Transferência enviada"),
        pix(
          "own",
          "Transferência enviada pelo Pix|Dona Sintética",
          ',"categoryId":"04000000"',
        ),
        row(
          '"id":"boleto","description":"Pagamento efetuado|Escola","amount":-10,"type":"DEBIT","operationType":"BOLETO"',
        ),
        row(
          '"id":"plain","amount":-10,"type":"DEBIT","operationType":"OUTROS"',
        ),
      ),
    ];
    const { data } = await create().transactions(
      resource(`accounts:${account}`),
    );
    expect(
      data.map((t) => [t.externalId, t.description, t.payee, t.method]),
    ).toEqual([
      ["text", "Ana Souza", "Ana Souza", "pix"],
      ["dated", "ANA SOUZA", "ANA SOUZA", "pix"],
      ["coded", "ANA SOUZA", "ANA SOUZA", "pix"],
      ["field", "Bruno Lima", "Bruno Lima", "pix"],
      ["both", "Texto do banco", "Bruno Lima", "pix"],
      ["nobody", "Transferência enviada", undefined, "pix"],
      ["own", "Transferência enviada pelo Pix", undefined, "pix"],
      ["boleto", "Escola", "Escola", "boleto"],
      ["plain", "Compra sintética", undefined, undefined],
    ]);
    expect(data[0]!.statement).toBe("Transferência enviada pelo Pix|Ana Souza");
    expect(data[4]!.statement).toBeUndefined();
  });
  it("treats dividends as income and suggests a subject only where one is clear", async () => {
    const of = (id: string, category: string, type: string, extra = "") =>
      row(
        `"id":"${id}","amount":${type === "DEBIT" ? -5 : 5},"type":"${type}","categoryId":"${category}"${extra}`,
      );
    replies[transactions] = [
      list(
        of("market", "10000000", "DEBIT"),
        of("light", "17020002", "DEBIT"),
        of("rent", "17010000", "DEBIT"),
        of("salary", "01010000", "CREDIT"),
        of("dividend", "03060000", "CREDIT"),
        of(
          "proceeds",
          "05090000",
          "CREDIT",
          ',"operationType":"RESGATE_APLIC_FINANCEIRA","description":"Valor recebido de Investimentos"',
        ),
        of("insurance", "200100000", "DEBIT"),
        of("laptop", "08020000", "DEBIT"),
        of("houseware", "17030000", "DEBIT"),
        of("mobile", "07010002", "DEBIT"),
        of("newer", "08990000", "DEBIT"),
        of("cashback", "08090000", "CREDIT"),
        of("unclear", "05000000", "DEBIT"),
      ),
    ];
    const { data } = await create().transactions(
      resource(`accounts:${account}`),
    );
    expect(data.map((t) => [t.externalId, t.role, t.category])).toEqual([
      ["market", undefined, "groceries"],
      ["light", undefined, "bolt"],
      ["rent", undefined, "key"],
      ["salary", undefined, "work"],
      ["dividend", undefined, "coins"],
      ["proceeds", undefined, "coins"],
      ["insurance", undefined, "umbrella"],
      ["laptop", undefined, "device-laptop"],
      ["houseware", undefined, "sofa"],
      ["mobile", undefined, "device-mobile"],
      // A subject created by Pluggy later still reaches its group.
      ["newer", undefined, "shopping"],
      ["cashback", undefined, "discount"],
      ["unclear", undefined, null],
    ]);
  });
  it("reads the invoices of a card and tells which one each charge belongs to", async () => {
    replies[`/accounts?itemId=${item}&type=CREDIT&page=1`] = [
      `{"results":[{"id":"${account}","itemId":"${item}","type":"CREDIT","name":"Cartão","balance":300,"currencyCode":"BRL","creditData":{"creditLimit":5000}}],"totalPages":1}`,
    ];
    replies[`/bills?accountId=${account}`] = [
      '{"results":[{"id":"old","dueDate":"2026-10-08T00:00:00.000Z","billClosingDate":"2026-10-02T00:00:00.000Z","totalAmount":80},{"id":"last","dueDate":"2026-11-09T00:00:00.000Z","billClosingDate":"2026-11-01T00:00:00.000Z","totalAmount":120.505}]}',
    ];
    const connector = create();
    const [card] = (await connector.resources(item, "cards")).data;
    expect(card).toMatchObject({
      creditLimit: "5000",
      terms: { closingDay: 1, dueDay: 9 },
      bills: [
        { dueMonth: "2026-11", closing: "2026-11-01", total: "120.505" },
        { dueMonth: "2026-10", closing: "2026-10-02", total: "80" },
      ],
    });
    replies[transactions] = [
      list(
        row(
          '"amount":10,"type":"DEBIT","creditCardMetadata":{"billId":"last"}',
        ),
        row(
          '"id":"open","amount":10,"type":"DEBIT","status":"PENDING","creditCardMetadata":{"billForecastDate":"2026-12"}',
        ),
      ),
    ];
    const { data } = await connector.transactions(card!);
    expect(data.map((t) => [t.status, t.dueMonth, t.review])).toEqual([
      ["posted", "2026-11", false],
      ["pending", "2026-12", false],
    ]);
  });
  it("takes a card's direction from the sign and never turns a bill payment into a refund", async () => {
    replies[transactions] = [
      list(
        row('"amount":159.2,"type":"CREDIT"'),
        row(
          '"id":"payment","amount":-500,"type":"DEBIT","operationType":"PAGAMENTO_FATURA"',
        ),
        row(
          '"id":"refund","amount":-20,"type":"CREDIT","operationType":"ESTORNO"',
        ),
        row(
          '"id":"abroad","amount":10,"amountInAccountCurrency":54.3187,"currencyCode":"USD","type":"DEBIT"',
        ),
      ),
    ];
    const { data } = await create().transactions(resource(`cards:${account}`));
    expect(
      data.map(({ amount, credit, role, currency }) => [
        amount,
        credit,
        role,
        currency,
      ]),
    ).toEqual([
      ["159.20", false, undefined, "BRL"],
      ["500.00", true, "invoice-payment", "BRL"],
      ["20.00", true, undefined, "BRL"],
      ["54.32", false, undefined, "BRL"],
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
});
