import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      entry: await app.planning.payOccurrence(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
