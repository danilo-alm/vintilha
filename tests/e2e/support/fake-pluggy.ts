import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

/** The only pair the double accepts; it exists nowhere else. */
export const syntheticKeys = {
  clientId: "5f0c9a1e-27d4-4b8a-9c36-e1d07b423f2a",
  clientSecret: "synthetic-pluggy-secret",
};
const products = ["accounts", "cards", "investments"] as const;
type Product = (typeof products)[number];
const known = "e2e00000-0000-4000-8000-";
/** The identifier of a test bank that the double knows; its end says what the bank has. */
export const syntheticItem = (has: readonly Product[] = products) =>
  `${known}${randomBytes(5).toString("hex")}0${has.reduce((sum, product) => sum + 2 ** products.indexOf(product), 0)}`;
/** Well formed, and of nobody. */
export const unknownItem = "00000000-0000-4000-8000-000000000000";

export async function startFakePluggy() {
  const calls: string[] = [];
  const advanced = new Set<string>();
  const statuses = new Map<string, string>();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://127.0.0.1");
    const send = (value: unknown, status = 200) => {
      response.statusCode = status;
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(value));
    };
    calls.push(`${request.method} ${url.pathname}`);
    if (url.pathname === "/auth") {
      let text = "";
      for await (const chunk of request) text += chunk;
      const { clientId, clientSecret } = JSON.parse(text);
      return clientId === syntheticKeys.clientId &&
        clientSecret === syntheticKeys.clientSecret
        ? send({ apiKey: "synthetic-pluggy-api-key" })
        : send({}, 401);
    }
    if (request.headers["x-api-key"] !== "synthetic-pluggy-api-key")
      return send({}, 403);
    /** `parent` is an item, or the item followed by the resource. */
    const has = (parent: string, product: Product) =>
      parent.startsWith(known) &&
      (Number(parent.slice(35, 36)) >> products.indexOf(product)) % 2 === 1;
    const [first, second] = url.pathname.slice(1).split("/");
    if (first === "items")
      return second?.startsWith(known)
        ? send({
            id: second,
            status: statuses.get(second) ?? "UPDATED",
            executionStatus: "SUCCESS",
            lastUpdatedAt: "2026-11-01T12:00:00Z",
            connector: { name: "Pluggy Bank", isSandbox: true },
          })
        : send({}, 404);
    if (url.pathname === "/accounts") {
      const itemId = url.searchParams.get("itemId")!;
      const type = url.searchParams.get("type")!;
      const card = type === "CREDIT";
      return send({
        totalPages: 1,
        results: has(itemId, card ? "cards" : "accounts")
          ? [
              {
                id: `${itemId}-${card ? "card" : "account"}`,
                itemId,
                type,
                name: card ? "Cartão Sintético" : "Conta Sintética",
                balance: card ? 42.1 : 1234.56,
                currencyCode: "BRL",
                updatedAt: "2026-11-01T12:00:00Z",
              },
            ]
          : [],
      });
    }
    if (url.pathname === "/bills") return send({ results: [] });
    if (url.pathname === "/v2/transactions") {
      const accountId = url.searchParams.get("accountId")!;
      const card = accountId.endsWith("-card");
      const movement = (id: string, amount: number, date: string) => ({
        id: `${accountId}-${id}`,
        accountId,
        currencyCode: "BRL",
        // A purchase takes from an account and adds to what a card owes.
        amount: card ? amount : -amount,
        date,
        status: "POSTED",
        type: "DEBIT",
      });
      return send({
        results: [
          {
            ...movement("transaction", 42.1, "2026-11-01T12:00:00Z"),
            description: "Compra sintética Open Finance",
            ...(card && {
              creditCardMetadata: { billForecastDate: "2026-11" },
            }),
          },
          ...(!card && advanced.has(accountId.slice(0, 36))
            ? [
                {
                  ...movement("next", 5.2, "2026-11-02T12:00:00Z"),
                  description: "Nova compra sintética",
                },
              ]
            : []),
        ],
      });
    }
    if (url.pathname === "/v2/investments") {
      const itemId = url.searchParams.get("itemId")!;
      return send({
        results: has(itemId, "investments")
          ? [
              {
                id: `${itemId}-fund`,
                itemId,
                name: "Fundo Sintético Open Finance",
                type: "MUTUAL_FUND",
                status: "ACTIVE",
                currencyCode: "BRL",
                quantity: 10.12345678,
                value: 100,
                balance: 1012.35,
                date: "2026-11-01",
              },
            ]
          : [],
      });
    }
    const fund = /^\/v2\/investments\/(.+)\/transactions$/u.exec(url.pathname);
    if (fund)
      return send({
        results: [
          {
            id: `${fund[1]}-purchase`,
            type: "BUY",
            quantity: 10.12345678,
            value: 100,
            amount: 1012.35,
            tradeDate: "2026-10-01",
            expenses: { incomeTax: 0 },
          },
        ],
      });
    return send({}, 404);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Fake provider unavailable");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    calls,
    /** One more movement in the account of this bank. */
    advance: (itemId: string) => void advanced.add(itemId),
    /** What Pluggy says of this bank from now on. */
    status: (itemId: string, status: string) =>
      void statuses.set(itemId, status),
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
