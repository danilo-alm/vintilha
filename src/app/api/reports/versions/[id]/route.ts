import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      version: await app.reports.version(cookie, (await context.params).id),
    }),
  );
}
