import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { importDetailPage } from "@/modules/imports/read-models/imports";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const params = new URL(request.url).searchParams;
  return privateHttp(request, false, async (app, cookie) => {
    const batch = await app.imports.get(cookie, (await context.params).id);
    const card = batch.target.type === "card";
    const named = batch.target.id !== null;
    return json(
      importDetailPage(
        batch,
        {
          accounts: named && !card ? await app.accounts.list(cookie) : [],
          cards: named && card ? await app.cards.list(cookie) : [],
        },
        { status: params.get("status"), fixed: params.get("fixed") },
      ),
    );
  });
}
