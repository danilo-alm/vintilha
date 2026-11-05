import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ matches: await app.ledger.transferMatches(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      entry: await app.ledger.linkTransfer(cookie, await readJson(request)),
    }),
  );
}
