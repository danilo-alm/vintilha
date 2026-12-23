import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function POST(request: Request) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json(
      {
        labels: await ledger.addStarterLabels(cookie, await readJson(request)),
      },
      201,
    ),
  );
}
