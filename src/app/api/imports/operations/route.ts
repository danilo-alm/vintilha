import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(
      await app.imports.importOperations(
        cookie,
        await readJson(request, 5_000_000),
      ),
    ),
  );
}
