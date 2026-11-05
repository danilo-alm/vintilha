import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ rates: await app.ledger.rates(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({ rate: await app.ledger.saveRate(cookie, await readJson(request)) }),
  );
}
