import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ planning }, cookie) =>
    json(
      await planning.budgets(
        cookie,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    ),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ planning }, cookie) =>
    json(
      { budget: await planning.createBudget(cookie, await readJson(request)) },
      201,
    ),
  );
}
