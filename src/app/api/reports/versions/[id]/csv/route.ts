import { privateHttp } from "@/entrypoints/application";
import { fileResponse, reportToCsv } from "@/entrypoints/reports-export";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ reports }, cookie) => {
    const version = await reports.version(cookie, (await context.params).id);
    return fileResponse(
      await reportToCsv(version.document),
      "text/csv; charset=utf-8",
      `vintilha-${version.type}-${version.from}-v${version.number}.csv`,
    );
  });
}
