import { createServer, type Server } from "node:http";

/**
 * Loopback double of the brapi v2 endpoints the adapters use, answering only synthetic tickers.
 * Counts calls so tests can prove ticker searches use the stored catalog, not the provider.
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
/** Weekday sessions from 03/08 to 04/11/2026: enough for the 5-day, 1-month and 3-month windows. */
function weekdays(from: string, to: string) {
  const days: [string, number][] = [];
  for (
    let at = Date.parse(`${from}T12:00:00Z`), i = 0;
    at <= Date.parse(`${to}T12:00:00Z`);
    at += 86_400_000
  ) {
    const weekday = new Date(at).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    // A slow invented drift with a weekly wobble; two decimals like a B3 price.
    days.push([
      new Date(at).toISOString().slice(0, 10),
      Math.round((20 + i * 0.05 + (i % 5) * 0.3) * 100) / 100,
    ]);
    i += 1;
  }
  return days;
}
const longSeries = weekdays("2026-08-03", "2026-11-04");
instruments.SNTG3 = {
  name: "Série Longa Sintética E2E S.A.",
  price: longSeries.at(-1)![1],
  previousClose: longSeries.at(-2)![1],
  marketTime: "2026-11-04T19:58:00.000Z",
  closes: longSeries,
};
/** What the ticker list answers besides the quoted instruments: classification only. */
const listing = [
  {
    symbol: "SNTE3",
    name: "SINTETICA E2E ON",
    assetType: "stock",
    subType: "stock",
  },
  {
    symbol: "SNTE4",
    name: "SINTETICA E2E PN",
    assetType: "stock",
    subType: "stock",
  },
  {
    symbol: "SNTE11",
    name: "SINTETICA E2E UNT",
    assetType: "stock",
    subType: "unit",
  },
  {
    symbol: "SNTF11",
    name: "FUNDO SINTETICO E2E",
    assetType: "fund",
    subType: "fii",
  },
  {
    symbol: "SNTI11",
    name: "INFRA SINTETICA E2E",
    assetType: "fund",
    subType: "fi-infra",
  },
  {
    symbol: "SNTG3",
    name: "SERIE LONGA SINTETICA E2E",
    assetType: "stock",
    subType: "stock",
  },
];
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
    if (url.pathname === "/api/v2/tickers") {
      const page = Number(url.searchParams.get("page") ?? "1");
      const key = `${url.pathname}:${page}`;
      calls.set(key, (calls.get(key) ?? 0) + 1);
      if (page !== 1)
        return send(400, { error: true, message: "x", code: "BAD_PAGE" });
      return send(200, {
        pagination: {
          page: 1,
          totalPages: 1,
          totalItems: listing.length,
          hasNextPage: false,
        },
        results: listing.map((item) => ({
          ...item,
          currency: "BRL",
          isActive: true,
        })),
      });
    }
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
