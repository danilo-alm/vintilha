import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ batch: await app.imports.get(cookie, (await context.params).id) }),
  );
}
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      batch: await app.imports.reprocess(
        cookie,
        (await context.params).id,
        await readJson(request, 1_000_000),
      ),
    }),
  );
}
