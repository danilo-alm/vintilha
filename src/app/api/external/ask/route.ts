import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ external }, cookie) => {
    const body = (await readJson(request)) as { question?: unknown };
    return json({
      answer: await external.ask(
        cookie,
        typeof body.question === "string" ? body.question : "",
      ),
    });
  });
}
