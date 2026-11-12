import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ sync }, cookie) =>
    json(
      await sync.changes(
        cookie,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    ),
  );
}
