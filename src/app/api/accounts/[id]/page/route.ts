import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  accountViewFilter,
  normalizeAccountView,
} from "@/modules/transactions/presentation/account-history";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const url = new URL(request.url);
  const view = normalizeAccountView(url.searchParams.get("view"));
  return privateHttp(request, false, async (app, cookie) => {
    const id = (await context.params).id;
    const filter = accountViewFilter(view);
    // Keep repository reads sequential; this page joins several aggregates and must not
    // fan them out against the shared PostgreSQL pool during concurrent visits.
    const account = await app.accounts.get(cookie, id);
    const summary = await app.balances.summary(cookie, id);
    const result = await app.ledger.query(cookie, { accountId: id, ...filter });
    const allAccounts = await app.accounts.list(cookie);
    const labels = await app.ledger.labels(cookie);
    const reconciliations = await app.reconciliations.list(cookie, id);
    const safeSummary = {
      balance: summary.balance,
      presentation: summary.presentation,
      reference: summary.reference
        ? {
            version: summary.reference.version,
            date: summary.reference.date,
            amount: summary.reference.amount,
            note: summary.reference.note,
          }
        : null,
      movementsCounted: summary.movementsCounted,
      pendingCount: summary.pendingCount,
      pendingAmount: summary.pendingAmount,
      latestMovement: summary.latestMovement,
      movementsBeforeReference: summary.movementsBeforeReference,
      currency: summary.currency,
      statement: summary.statement ?? null,
    };
    const recent = result.entries.slice(0, 20);
    const entryIds = new Set(recent.map((entry) => entry.id));
    return json({
      account,
      summary: safeSummary,
      today: todayInBrazil(),
      view,
      entryCount: result.entries.length,
      result: {
        entries: recent.map((entry) => ({
          id: entry.id,
          kind: entry.kind,
          amount: entry.amount,
          currency: entry.currency,
          accountId: entry.accountId,
          destinationAccountId: entry.destinationAccountId,
          date: entry.date,
          destinationDate: entry.destinationDate,
          destinationAmount: entry.destinationAmount,
          destinationCurrency: entry.destinationCurrency,
          description: entry.description,
          payee: entry.payee,
          categoryId: entry.categoryId,
          tagIds: entry.tagIds,
          status: entry.status,
          direction: entry.direction,
          splits:
            entry.splits?.map(({ categoryId }) => ({ categoryId })) ?? null,
          cardPayment: Boolean(entry.cardPayment),
          reconciliationId: Boolean(entry.reconciliationId),
        })),
        evidence: result.evidence.filter((item) => entryIds.has(item.entryId)),
        pending: result.pending.filter((item) => entryIds.has(item.entryId)),
        unconverted: result.unconverted.filter((item) =>
          entryIds.has(item.entryId),
        ),
        filters: { accountId: id, ...filter },
      },
      accounts: allAccounts.map(
        ({ id: accountId, nickname, institutionId, currency, archived }) => ({
          id: accountId,
          nickname,
          institutionId,
          currency,
          archived,
        }),
      ),
      labels: labels.map(({ id: labelId, name, type, icon, parentId }) => ({
        id: labelId,
        name,
        type,
        icon,
        parentId,
      })),
      openReconciliationId:
        reconciliations.find((item) => item.status === "open")?.id ?? null,
    });
  });
}
