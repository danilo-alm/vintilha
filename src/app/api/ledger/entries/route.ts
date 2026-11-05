import { filtersFromQuery } from "@/modules/transactions/presentation/filters-query";
import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ ledger }, cookie) =>
    json(
      await ledger.query(
        cookie,
        filtersFromQuery(new URL(request.url).searchParams),
      ),
    ),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json({ entry: await ledger.create(cookie, await readJson(request)) }, 201),
  );
}
