import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string; chargeId: string }> };
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      charge: await app.cards.updateCharge(
        cookie,
        (await context.params).id,
        (await context.params).chargeId,
        await readJson(request),
      ),
    }),
  );
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      await app.cards.removeCharge(
        cookie,
        (await context.params).id,
        (await context.params).chargeId,
        await readJson(request),
      ),
    ),
  );
}
