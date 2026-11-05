import { identityHttp } from "@/entrypoints/identity";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return identityHttp(request, false, true, async (app, cookie) =>
    json(await app.administration.get(cookie, (await context.params).id)),
  );
}
export async function PATCH(request: Request, context: Context) {
  return identityHttp(request, true, true, async (app, cookie) => {
    await app.administration.update(
      cookie,
      (await context.params).id,
      await readJson(request),
    );
    return json({ ok: true });
  });
}
export async function DELETE(request: Request, context: Context) {
  return identityHttp(request, true, true, async (app, cookie) =>
    json(
      await app.administration.delete(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    ),
  );
}
