import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      reconciliation: await app.reconciliations.get(
        cookie,
        (await context.params).id,
      ),
    }),
  );
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.reconciliations.remove(cookie, (await context.params).id)),
  );
}
