import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ notifications }, cookie) => {
    const body = (await readJson(request)) as { ids?: unknown };
    return json(
      await notifications.markRead(
        cookie,
        Array.isArray(body.ids)
          ? body.ids.filter((id): id is string => typeof id === "string")
          : "all",
      ),
    );
  });
}
