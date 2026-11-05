import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.ledger.batchUndo(cookie, (await context.params).id)),
  );
}
