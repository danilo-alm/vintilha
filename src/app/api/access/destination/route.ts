import { identityHttp } from "@/entrypoints/identity";
import { json } from "@/entrypoints/http";
import { destination } from "@/modules/administration/application/administration";
export async function GET(request: Request) {
  return identityHttp(request, false, false, async (app, cookie) =>
    json({ destination: destination(await app.access.identity(cookie)) }),
  );
}
