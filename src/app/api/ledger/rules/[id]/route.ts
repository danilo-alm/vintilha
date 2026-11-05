import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ ledger }, cookie) => {
    const body = (await readJson(request)) as {
      version?: number;
      details?: unknown;
    };
    return json({
      rule: await ledger.saveRule(
        cookie,
        body.details,
        (await context.params).id,
        body.version,
      ),
    });
  });
}
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json(await ledger.removeRule(cookie, (await context.params).id)),
  );
}
