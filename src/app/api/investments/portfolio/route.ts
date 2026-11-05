import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ investments }, cookie) =>
    json(
      await investments.portfolio(
        cookie,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    ),
  );
}
