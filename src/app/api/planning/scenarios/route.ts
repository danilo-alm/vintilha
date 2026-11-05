import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ planning }, cookie) =>
    json(await planning.scenarios(cookie)),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ planning }, cookie) =>
    json(
      {
        scenario: await planning.createScenario(
          cookie,
          await readJson(request),
        ),
      },
      201,
    ),
  );
}
