import { getLocale } from "next-intl/server";
import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return privateHttp(request, false, async ({ reportFiles }, cookie) =>
    json(
      await reportFiles.status(
        cookie,
        (await context.params).id,
        new URL(request.url).searchParams.get("locale") ?? (await getLocale()),
      ),
    ),
  );
}
