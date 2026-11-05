import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      preview: await app.reconciliations.adjustmentPreview(
        cookie,
        (await context.params).id,
      ),
    }),
  );
}
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      await app.reconciliations.adjust(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    ),
  );
}
