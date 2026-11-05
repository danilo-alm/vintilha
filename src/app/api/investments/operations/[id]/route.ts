import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      operation: await app.investments.changeOperation(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      await app.investments.removeOperation(cookie, (await context.params).id),
    ),
  );
}
