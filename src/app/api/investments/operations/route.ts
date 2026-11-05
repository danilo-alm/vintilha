import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      operations: await app.investments.operations(
        cookie,
        new URL(request.url).searchParams.get("assetId") ?? undefined,
      ),
    }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      operation: await app.investments.addOperation(
        cookie,
        await readJson(request),
      ),
    }),
  );
}
