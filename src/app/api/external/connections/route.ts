import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
export async function GET(request: Request) {
  return privateHttp(request, false, async (app, cookie) =>
    json({ connections: await app.external.connections(cookie) }),
  );
}
export async function POST(request: Request) {
  return privateHttp(request, true, async (app, cookie) =>
    json(await app.external.connectAccount(cookie)),
  );
}
