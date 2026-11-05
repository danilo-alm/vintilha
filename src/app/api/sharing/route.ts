import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json(await app.sharing.overview(cookie)),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      expense: await app.sharing.create(cookie, await readJson(request)),
    }),
  );
}
