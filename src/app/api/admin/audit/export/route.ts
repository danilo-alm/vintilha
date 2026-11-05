import { identityHttp } from "@/entrypoints/identity";
import { auditCsv } from "@/modules/administration/domain/audit";
export async function GET(request: Request) {
  return identityHttp(request, false, true, async (app, cookie) => {
    const events = await app.administration.auditExport(
      cookie,
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return new Response(auditCsv(events), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vintilha-audit.csv"',
        "Cache-Control": "no-store",
      },
    });
  });
}
