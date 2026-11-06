import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

/** Records the latest market price as the person's quote; a day with a quote keeps it. */
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ investmentMarket }, cookie) =>
    json(await investmentMarket.recordQuotes(cookie, await readJson(request))),
  );
}
