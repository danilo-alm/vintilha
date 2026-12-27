import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
/** The answer never carries the keys: the page reads only how the Client ID ends. */
export async function PUT(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.openFinance.saveKeys(cookie, await readJson(request))),
  );
}
export async function DELETE(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.openFinance.removeKeys(cookie)),
  );
}
