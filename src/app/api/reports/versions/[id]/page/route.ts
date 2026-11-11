import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";

type Context = { params: Promise<{ id: string }> };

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
    const totalRows = Object.fromEntries(
      version.document.sections.map((section) => [
        section.key,
        section.rows.length,
      ]),
    );
    return json({
      version: {
        id: version.id,
        type: version.type,
        number: version.number,
        origin: version.origin,
        document: {
          type: version.document.type,
          from: version.document.from,
          to: version.document.to,
          currency: version.document.currency,
          basis: version.document.basis,
          accountNames: version.document.accountNames,
          generatedAt: version.document.generatedAt,
          limitations: version.document.limitations,
          sections: version.document.sections.map((section) => ({
            key: section.key,
            columns: section.columns,
            rows: section.rows.slice(0, 200),
          })),
        },
      },
      totalRows,
      closing: closing && {
        status: closing.status,
        changedSince: closing.changedSince,
        currentResult: closing.currentResult,
        totals: { result: closing.totals.result },
      },
    });
  });
}
