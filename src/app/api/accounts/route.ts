import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ accounts }, cookie) =>
    json({ accounts: await accounts.list(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ accounts }, cookie) =>
    json(
      {
        account: await accounts.create(
          cookie,
          await readJson(request),
          request.headers.get("Idempotency-Key") ?? undefined,
        ),
      },
      201,
    ),
  );
}
