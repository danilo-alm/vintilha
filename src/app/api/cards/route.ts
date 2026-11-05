import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ cards }, cookie) =>
    json({ cards: await cards.list(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ cards }, cookie) =>
    json({ card: await cards.create(cookie, await readJson(request)) }, 201),
  );
}
