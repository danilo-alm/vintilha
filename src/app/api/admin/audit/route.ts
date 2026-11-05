import { identityHttp } from "@/entrypoints/identity";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return identityHttp(request, false, true, async (app, cookie) =>
    json(
      await app.administration.audit(
        cookie,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    ),
  );
}
