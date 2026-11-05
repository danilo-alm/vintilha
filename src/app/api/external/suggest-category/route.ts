import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ external }, cookie) =>
    json({ suggestions: await external.suggestCategories(cookie, [], []) }),
  );
}
