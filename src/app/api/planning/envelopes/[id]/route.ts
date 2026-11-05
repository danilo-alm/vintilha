import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      envelope: await app.planning.changeEnvelope(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
