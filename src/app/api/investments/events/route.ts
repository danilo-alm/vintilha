import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      events: await app.investments.events(
        cookie,
        new URL(request.url).searchParams.get("assetId") ?? undefined,
      ),
    }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      event: await app.investments.addEvent(cookie, await readJson(request)),
    }),
  );
}
