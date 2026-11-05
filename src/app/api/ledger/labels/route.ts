import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ ledger }, cookie) =>
    json({ labels: await ledger.labels(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ ledger }, cookie) =>
    json(
      { label: await ledger.saveLabel(cookie, await readJson(request)) },
      201,
    ),
  );
}
