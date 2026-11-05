import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ cards }, cookie) =>
    json(await cards.invoices(cookie, (await context.params).id)),
  );
}
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ cards }, cookie) =>
    json({
      card: await cards.update(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
