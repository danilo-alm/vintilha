import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ planning }, cookie) =>
    json({ suggestions: await planning.suggestions(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ planning }, cookie) =>
    json(await planning.dismissSuggestion(cookie, await readJson(request))),
  );
}
