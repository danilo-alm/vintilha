import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
import { importsPage } from "@/modules/imports/read-models/imports";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) => {
    const batches = await app.imports.list(cookie);
    const [accounts, cards] = batches.length
      ? await Promise.all([app.accounts.list(cookie), app.cards.list(cookie)])
      : [[], []];
    return json(importsPage(batches, accounts, cards));
  });
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      batch: await app.imports.commit(
        cookie,
        await readJson(request, 5_000_000),
      ),
    }),
  );
}
