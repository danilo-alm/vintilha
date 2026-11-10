import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ balances }, cookie) =>
    json(await balances.summaries(cookie)),
  );
}
