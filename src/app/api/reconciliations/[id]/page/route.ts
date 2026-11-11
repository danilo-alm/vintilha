import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { todayInBrazil } from "@/lib/brazil-date";
import { ApplicationFailure } from "@/modules/access/application/access";
import type { Label } from "@/modules/transactions/domain/ledger";

type Context = { params: Promise<{ id: string }> };
const shownMovements = 50;

export async function GET(request: Request, context: Context) {
  return privateHttp(request, false, async (app, cookie) => {
    const { id } = await context.params;
    const reconciliation = await app.reconciliations.get(cookie, id);
    const allAccounts = await app.accounts.list(cookie);
    const account = allAccounts.find(
      (candidate) => candidate.id === reconciliation.accountId,
    );
    if (!account) throw new ApplicationFailure("notFound");
    const labels = await app.ledger.labels(cookie);
    const result = await app.ledger.query(cookie, {
      accountId: reconciliation.accountId,
      from: reconciliation.from,
      to: reconciliation.to,
    });
    const accountSummary = {
      id: account.id,
      nickname: account.nickname,
      currency: account.currency,
      institutionId: account.institutionId,
    };
    const entries = result.entries.slice(0, shownMovements);
    const entryIds = new Set(entries.map((entry) => entry.id));
    // The inline movement form needs categories and tags even when the statement has no entries.
    const relevantLabels = labels.map(
      ({ id: labelId, name, type, icon, parentId }: Label) => ({
        id: labelId,
        name,
        type,
        icon,
        parentId,
      }),
    );
    const relevantAccounts = allAccounts.map(
      ({
        id: accountId,
        nickname,
        institutionId,
        currency,
        archived,
        type,
      }) => ({
        id: accountId,
        nickname,
        institutionId,
        currency,
        archived,
        type,
      }),
    );
    const relevantLegs = (values: typeof result.evidence) =>
      values.filter((value) => entryIds.has(value.entryId));
    return json({
      item: {
        id: reconciliation.id,
        version: reconciliation.version,
        accountId: reconciliation.accountId,
        from: reconciliation.from,
        to: reconciliation.to,
        statementBalance: reconciliation.statementBalance,
        calculated: reconciliation.calculated,
        difference: reconciliation.difference,
        status: reconciliation.status,
        note: reconciliation.note,
        limitation: reconciliation.limitation,
        referenceDate: reconciliation.referenceDate,
        pendingCount: reconciliation.pendingCount,
        canClose: reconciliation.canClose,
        adjustmentEntryId: reconciliation.adjustmentEntryId,
        entryCount: reconciliation.entryIds.length,
        movementCount: reconciliation.movements.length,
      },
      account: accountSummary,
      accounts: relevantAccounts,
      labels: relevantLabels,
      today: todayInBrazil(),
      result: {
        filters: result.filters,
        entries: entries.map((entry) => ({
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
        evidence: relevantLegs(result.evidence),
        pending: relevantLegs(result.pending),
        unconverted: relevantLegs(result.unconverted),
        entryCount: result.entries.length,
      },
    });
  });
}
