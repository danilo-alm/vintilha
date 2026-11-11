import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { amountFromRaw } from "@/modules/imports/components/csv-mapping";
import type { ImportRowStatus } from "@/modules/transactions/domain/ledger";

type Context = { params: Promise<{ id: string }> };
const lineLimit = 500;
const statuses = ["imported", "duplicate", "skipped"] as const;

export async function GET(request: Request, context: Context) {
  const params = new URL(request.url).searchParams;
  const requestedStatus = params.get("status");
  const fixedText = params.get("fixed") ?? "";
  const fixed = /^\d+$/u.test(fixedText) ? Number(fixedText) : 0;
  return privateHttp(request, false, async (app, cookie) => {
    const batch = await app.imports.get(cookie, (await context.params).id);
    const firstWithLines =
      statuses.find((status) => batch.counts[status] > 0) ?? "imported";
    const status =
      statuses.find((item) => item === requestedStatus) ?? firstWithLines;
    const allRows = batch.rows;
    const lines = allRows
      .filter((row) => row.status === status)
      .slice(0, lineLimit)
      .map(
        ({
          line,
          date,
          amount,
          description,
          payee,
          recordId,
          status: rowStatus,
        }) => ({
          line,
          date,
          amount,
          description,
          payee,
          recordId,
          status: rowStatus,
        }),
      );
    const rejected = allRows
      .filter((row) => row.status === "rejected")
      .map((row) => ({
        line: row.line,
        raw: row.raw,
        reason: row.reason,
        date: row.date ?? "",
        amount:
          row.amount ?? amountFromRaw(row.raw, batch.format, batch.options),
        description: row.description,
      }));
    const accountTarget =
      batch.target.type !== "card" && batch.target.id
        ? (await app.accounts.list(cookie)).find(
            (item) => item.id === batch.target.id,
          )
        : undefined;
    const cardTarget =
      batch.target.type === "card" && batch.target.id
        ? (await app.cards.list(cookie)).find(
            (item) => item.id === batch.target.id,
          )
        : undefined;
    const target = cardTarget ?? accountTarget;
    const cycle =
      typeof batch.options.cycle === "string" ? batch.options.cycle : null;
    return json({
      batch: {
        id: batch.id,
        target: batch.target,
        format: batch.format,
        fileName: batch.fileName,
        recordedAt: batch.recordedAt,
        counts: batch.counts as Record<ImportRowStatus, number>,
        lines,
        lineCount: batch.counts[status],
        rejected,
        status,
        fixed,
        cycle,
      },
      target: target
        ? {
            id: target.id,
            nickname: target.nickname,
            currency: target.currency,
            institutionId: target.institutionId,
          }
        : null,
      lineLimit,
    });
  });
}
