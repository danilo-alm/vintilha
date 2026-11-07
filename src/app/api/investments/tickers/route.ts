import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

/** Exchange tickers matching `q`, for registering an asset. Read through the shared cache. */
export async function GET(request: Request) {
  return privateHttp(request, false, async ({ investmentMarket }, cookie) =>
    json(
      await investmentMarket.searchTickers(
        cookie,
        new URL(request.url).searchParams.get("q") ?? "",
      ),
    ),
  );
}
