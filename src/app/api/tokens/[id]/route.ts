import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, context: Context) {
  return privateHttp(request, true, async (app, cookie) =>
    json({ token: await app.tokens.revoke(cookie, (await context.params).id) }),
  );
}
