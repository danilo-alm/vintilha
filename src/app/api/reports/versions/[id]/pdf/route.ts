import { privateHttp } from "@/entrypoints/application";
import { fileResponse } from "@/entrypoints/reports-export";
import { json, readJson } from "@/entrypoints/http";
import { getLocale } from "next-intl/server";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ reportFiles }, cookie) => {
    const result = await reportFiles.download(
      cookie,
      (await context.params).id,
      new URL(request.url).searchParams.get("locale") ?? (await getLocale()),
    );
    return fileResponse(result.bytes, "application/pdf", result.name);
  });
}
export async function POST(request: Request, context: Context) {
  return privateHttp(request, true, async ({ reportFiles }, cookie) => {
    const result = await reportFiles.request(
      cookie,
      (await context.params).id,
      await readJson(request),
    );
    return json(result, result.status === "ready" ? 200 : 202);
  });
}
