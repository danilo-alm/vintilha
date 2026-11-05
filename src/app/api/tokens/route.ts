import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ tokens: await app.tokens.list(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.tokens.create(cookie, await readJson(request))),
  );
}
