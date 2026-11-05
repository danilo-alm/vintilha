import { identityHttp } from "@/entrypoints/identity";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return identityHttp(request, false, true, async (app, cookie) =>
    json(await app.administration.list(cookie)),
  );
}
export async function POST(request: Request) {
  return identityHttp(request, true, true, async (app, cookie) => {
    await app.administration.create(cookie, await readJson(request));
    return json({ ok: true }, 201);
  });
}
