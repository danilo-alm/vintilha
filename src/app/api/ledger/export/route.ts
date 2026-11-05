import { filtersFromQuery } from "@/modules/transactions/presentation/filters-query";
import { privateHttp } from "@/entrypoints/application";

export async function GET(request: Request) {
  return privateHttp(request, false, async ({ ledger }, cookie) => {
    const csv = await ledger.exportCsv(
      cookie,
      filtersFromQuery(new URL(request.url).searchParams),
    );
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vintilha-movements.csv"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
