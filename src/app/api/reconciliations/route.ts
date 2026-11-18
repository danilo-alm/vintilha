import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({
      items: await app.reconciliations.list(
        cookie,
        new URL(request.url).searchParams.get("accountId") ?? undefined,
      ),
    }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      {
        reconciliation: await app.reconciliations.start(
          cookie,
          await readJson(request),
        ),
      },
      201,
    ),
  );
}
