import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ planning }, cookie) =>
    json(
      await planning.envelopesPage(
        cookie,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
    ),
  );
}
