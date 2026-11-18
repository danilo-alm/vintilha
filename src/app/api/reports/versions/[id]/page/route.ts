import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { reportDetailPage } from "@/modules/reports/read-models/closings";

type Context = { params: Promise<{ id: string }> };

/** Report content stays online-only, so this screen keeps its own read. */
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) => {
    const { id } = await context.params;
    const version = await app.reports.version(cookie, id);
    const closing =
      version.origin === "closing"
        ? (await app.reports.closings(cookie)).find(
            (item) => item.reportVersionId === version.id,
          )
        : undefined;
    return json(reportDetailPage(version, closing));
  });
}
