import { createServer, type Server } from "node:http";

/**
 * Loopback double of the two brapi v2 endpoints the adapter uses, answering only synthetic
 * tickers. Counts the calls per symbol so a test can prove the caches spared the provider.
 */
export const fakeBrapiToken = "synthetic-e2e-brapi-token";
const sessionSeconds = (date: string) => Date.parse(`${date}T13:00:00Z`) / 1000;
interface Instrument {
  name: string;
  price: number;
  previousClose: number;
  marketTime: string;
  closes: [string, number][];
}
/** Every figure here is invented; none is a real quote. */
const instruments: Record<string, Instrument> = {
  SNTE3: {
    name: "Empresa Sintética E2E S.A.",
    price: 41.18,
    previousClose: 40.5,
    marketTime: "2026-11-04T19:58:00.000Z",
    closes: [
      ["2026-10-29", 39.2],
      ["2026-10-30", 39.85],
      ["2026-11-03", 40.5],
      ["2026-11-04", 41.18],
    ],
  },
  SNTF11: {
    name: "Fundo Sintético E2E",
    price: 98.4,
    previousClose: 99.1,
    marketTime: "2026-11-04T19:58:00.000Z",
    closes: [
      ["2026-11-03", 99.1],
      ["2026-11-04", 98.4],
    ],
  },
};
export const failingSymbol = "SNTX3";

export async function startFakeBrapi() {
  const calls = new Map<string, number>();
  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === "/__calls")
      return send(200, Object.fromEntries(calls));
    if (request.headers.authorization !== `Bearer ${fakeBrapiToken}`)
      return send(401, { error: true, message: "x", code: "INVALID_TOKEN" });
    const symbol = url.searchParams.get("symbols") ?? "";
    const key = `${url.pathname}:${symbol}`;
    calls.set(key, (calls.get(key) ?? 0) + 1);
    if (symbol === failingSymbol)
      return send(503, { error: true, message: "x", code: "UNAVAILABLE" });
    const found = instruments[symbol];
    if (!found)
      return send(404, { error: true, message: "x", code: "NOT_FOUND" });
    if (url.pathname === "/api/v2/stocks/quote")
      return send(200, {
        results: [
          {
            requestedSymbol: symbol,
            symbol,
            changed: false,
            data: {
              longName: found.name,
              shortName: found.name,
              currency: "BRL",
              regularMarketPrice: found.price,
              regularMarketPreviousClose: found.previousClose,
              regularMarketChangePercent:
                ((found.price - found.previousClose) / found.previousClose) *
                100,
              regularMarketTime: found.marketTime,
            },
          },
        ],
      });
    if (url.pathname === "/api/v2/stocks/historical")
      return send(200, {
        results: [
          {
            requestedSymbol: symbol,
            symbol,
            data: {
              usedRange: url.searchParams.get("range"),
              usedInterval: "1d",
              historicalDataPrice: found.closes.map(([date, close]) => ({
                date: sessionSeconds(date),
                close,
                adjustedClose: close,
              })),
            },
          },
        ],
      });
    return send(404, { error: true, message: "x", code: "NOT_FOUND" });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No fake brapi port");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
