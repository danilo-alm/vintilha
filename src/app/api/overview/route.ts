import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json(
      await app.overview.month(cookie, {
        ...(new URL(request.url).searchParams.get("month")
          ? { month: new URL(request.url).searchParams.get("month") }
          : {}),
        ...(new URL(request.url).searchParams.getAll("accountId").length
          ? {
              accountIds: new URL(request.url).searchParams.getAll("accountId"),
            }
          : {}),
      }),
    ),
  );
}
