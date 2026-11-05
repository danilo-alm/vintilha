import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json({
      obligation: await app.sharing.createObligation(
        cookie,
        await readJson(request),
      ),
    }),
  );
}
