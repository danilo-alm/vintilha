import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ investments }, cookie) =>
    json(await investments.asset(cookie, (await context.params).id)),
  );
}
export async function PATCH(request: Request, context: Context) {
  return privateHttp(request, true, async ({ investments }, cookie) =>
    json({
      asset: await investments.changeAsset(
        cookie,
        (await context.params).id,
        await readJson(request),
      ),
    }),
  );
}
