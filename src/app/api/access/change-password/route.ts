import { identityHttp } from "@/entrypoints/identity";
import { json, readJson } from "@/entrypoints/http";
export async function POST(request: Request) {
  return identityHttp(request, true, false, async (app, cookie) => {
    await app.administration.changePassword(cookie, await readJson(request));
    return json({ ok: true });
  });
}
