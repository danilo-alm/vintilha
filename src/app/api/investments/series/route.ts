import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      portfolio: await app.investments.series(cookie),
      netWorth: await app.investments.netWorthSeries(cookie),
    }),
  );
}
