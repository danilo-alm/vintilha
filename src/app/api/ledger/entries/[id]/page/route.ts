import { privateHttp } from "@/entrypoints/application";
import { json } from "@/entrypoints/http";
import { toPresentation } from "@/modules/currencies/domain/fx";
import { legs } from "@/modules/transactions/domain/ledger";
import { transactionBackTarget } from "@/modules/transactions/presentation/account-history";
import type { Ledger } from "@/modules/transactions/application/ledger";

type Context = { params: Promise<{ id: string }> };
type LedgerEntry = Awaited<ReturnType<Ledger["get"]>>;

export async function GET(request: Request, context: Context) {
  const back = new URL(request.url).searchParams.get("back") ?? "";
  return privateHttp(request, false, async (app, cookie) => {
    const id = (await context.params).id;
    // Keep the read path sequential because it joins several private services.
    const rawEntry = await app.ledger.get(cookie, id);
    const accounts = await app.accounts.list(cookie);
    const labels = await app.ledger.labels(cookie);
    const rates = await app.ledger.rates(cookie);
    const files = await app.attachments.list(cookie, id);
    const matches = await app.ledger.transferMatches(cookie);
    const rawMatch = matches.find(
      (item) => item.outflowId === id || item.inflowId === id,
    );
    const otherId = rawMatch
      ? rawMatch.outflowId === id
        ? rawMatch.inflowId
        : rawMatch.outflowId
      : null;
    const other = otherId
      ? await app.ledger.get(cookie, otherId).catch(() => null)
      : null;
    const computedLegs = legs(rawEntry).map((leg) => ({
      ...leg,
      converted: toPresentation(leg.amount, leg.currency, leg.date, rates),
    }));
    return json({
      entry: projectEntry(rawEntry),
      accounts: accounts.map(
        ({ id: accountId, nickname, institutionId, currency }) => ({
          id: accountId,
          nickname,
          institutionId,
          currency,
        }),
      ),
      labels: labels.map(({ id: labelId, name, type, icon, parentId }) => ({
        id: labelId,
        name,
        type,
        icon,
        parentId,
      })),
      legs: computedLegs,
      files: files.map(({ id: fileId, fileName, contentType, size }) => ({
        id: fileId,
        fileName,
        contentType,
        size,
      })),
      match: rawMatch
        ? {
            outflowId: rawMatch.outflowId,
            inflowId: rawMatch.inflowId,
            daysApart: rawMatch.daysApart,
          }
        : null,
      other: other
        ? {
            id: other.id,
            version: other.version,
            description: other.description,
            accountId: other.accountId,
            date: other.date,
            amount: other.amount,
            currency: other.currency,
          }
        : null,
      backHref: transactionBackTarget(new URLSearchParams(back), accounts),
    });
  });
}

function projectEntry(entry: LedgerEntry) {
  const mergedEnd = entry.mergedEnd;
  return {
    id: entry.id,
    version: entry.version,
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
    notes: entry.notes,
    categoryId: entry.categoryId,
    tagIds: entry.tagIds,
    status: entry.status,
    direction: entry.direction,
    splits:
      entry.splits?.map(({ id, categoryId, amount, note }) => ({
        id,
        categoryId,
        amount,
        note,
      })) ?? null,
    cardPayment: entry.cardPayment
      ? {
          cardId: entry.cardPayment.cardId,
          cycle: entry.cardPayment.cycle,
        }
      : null,
    reconciliationId: Boolean(entry.reconciliationId),
    ruleId: entry.ruleId ?? null,
    origin: {
      original: {
        payee: entry.origin.original.payee,
        description: entry.origin.original.description,
      },
    },
    mergedFrom: entry.mergedFrom
      ? {
          amount: entry.mergedFrom.amount,
          currency: entry.mergedFrom.currency,
          description: entry.mergedFrom.description,
        }
      : null,
    mergedEnd: mergedEnd
      ? {
          id: mergedEnd.id,
          description: mergedEnd.description,
          accountId: mergedEnd.accountId,
          date: mergedEnd.date,
          amount: mergedEnd.amount,
          currency: mergedEnd.currency,
        }
      : null,
  };
}
