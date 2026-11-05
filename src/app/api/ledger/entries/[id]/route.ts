import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ ledger }, cookie) =>
    json({ entry: await ledger.get(cookie, (await context.params).id) }),
  );
}
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json({
      entry: await ledger.update(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json(
      await ledger.remove(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    ),
  );
}
