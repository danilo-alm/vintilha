import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ balances }, cookie) => {
    const { id } = await context.params;
    return json({
      summary: await balances.summary(cookie, id),
      history: await balances.history(cookie, id),
    });
  });
}
export async function PUT(request: Request, context: Context) {
  return privateHttp(request, true, async ({ balances }, cookie) =>
    json({
      summary: await balances.setReference(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
