import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      items: await app.review.items(cookie),
      counts: await app.review.counts(cookie),
    }),
  );
}
