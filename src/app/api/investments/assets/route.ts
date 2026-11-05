import { privateHttp } from "@/entrypoints/application";
import { json, readJson } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ investments }, cookie) =>
    json({ assets: await investments.assets(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async ({ investments }, cookie) =>
    json(
      { asset: await investments.createAsset(cookie, await readJson(request)) },
      201,
    ),
  );
}
