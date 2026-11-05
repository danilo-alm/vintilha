import { identityHttp } from "@/entrypoints/identity";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return identityHttp(request, false, true, async (app, cookie) =>
    json({
      status: await app.administration.status(cookie),
      operations: await app.administration.operations(cookie),
    }),
  );
}
