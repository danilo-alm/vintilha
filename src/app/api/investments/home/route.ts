import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      ...(await app.investments.home(cookie)),
      marketConfigured: (await app.investmentMarket.status(cookie)).configured,
    }),
  );
}
