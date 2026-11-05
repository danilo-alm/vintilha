import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ external }, cookie) => {
    const body = (await readJson(request)) as { tickers?: unknown };
    return json({
      quotes: await external.refreshQuotes(
        cookie,
        Array.isArray(body.tickers)
          ? body.tickers.filter((v): v is string => typeof v === "string")
          : [],
      ),
    });
  });
}
