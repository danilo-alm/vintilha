import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };
/** Public market context of one of the person's assets, read through the shared cache. */
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ investmentMarket }, cookie) => {
    const { id } = await context.params;
    if (new URL(request.url).searchParams.get("view") === "quote")
      return json(await investmentMarket.assetQuote(cookie, id));
    return json(await investmentMarket.asset(cookie, id));
  });
}
