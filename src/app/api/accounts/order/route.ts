import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function PUT(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      accounts: await app.accounts.reorder(cookie, await readJson(request)),
    }),
  );
}
