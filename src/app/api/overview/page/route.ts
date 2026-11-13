import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { overviewInput } from "@/modules/overview/read-models/overview";

export async function GET(request: Request) {
  const input = overviewInput(new URL(request.url).searchParams);
  return privateHttp(request, false, async ({ overview }, cookie) =>
    json(await overview.page(cookie, input)),
  );
}
