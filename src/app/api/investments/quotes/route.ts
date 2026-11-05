import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function POST(request: Request) {
  return privateHttp(request, true, async ({ investments }, cookie) =>
    json(
      { quote: await investments.addQuote(cookie, await readJson(request)) },
      201,
    ),
  );
}
