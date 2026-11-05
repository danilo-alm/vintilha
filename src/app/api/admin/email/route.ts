import { identityHttp } from "@/entrypoints/identity";
import { json, readJson } from "@/entrypoints/http";
export async function GET(request: Request) {
  return identityHttp(request, false, true, async (app, cookie) =>
    json(await app.administration.emailPanel(cookie)),
  );
}
export async function POST(request: Request) {
  return identityHttp(request, true, true, async (app, cookie) =>
    json(
      await app.administration.emailCommand(cookie, await readJson(request)),
    ),
  );
}
