import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
/** Public market context of one of the person's assets, read through the shared cache. */
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ investmentMarket }, cookie) =>
    json(await investmentMarket.asset(cookie, (await context.params).id)),
  );
}
