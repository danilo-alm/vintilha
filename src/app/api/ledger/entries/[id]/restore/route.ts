import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
/** Undoes the removal of an entry, with the version it had when it was removed. */
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json({
      entry: await ledger.restore(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
