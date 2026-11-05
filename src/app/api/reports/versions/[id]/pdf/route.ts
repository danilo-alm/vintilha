import { privateHttp } from "@/entrypoints/application";
import { fileResponse, reportToPdf } from "@/entrypoints/reports-export";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async ({ reports, pdf }, cookie) => {
    const version = await reports.version(cookie, (await context.params).id);
    return fileResponse(
      pdf.render(await reportToPdf(version.document, version.number)),
      "application/pdf",
      `vintilha-${version.type}-${version.from}-v${version.number}.pdf`,
    );
  });
}
