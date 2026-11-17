import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { AccountView } from "@/modules/accounts/domain/account";
import { toPresentation } from "@/modules/currencies/domain/fx";
import {
  legs,
  presentEntry,
  transferCandidates,
  type EntryView,
  type LedgerState,
} from "../domain/ledger";
import { transactionBackTarget } from "../presentation/account-history";

function projectEntry(entry: EntryView) {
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
      ? { cardId: entry.cardPayment.cardId, cycle: entry.cardPayment.cycle }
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

/**
 * The movement detail: the movement with its legs in the presentation currency, its files, the
 * transfer it may pair with, and where "back" leads. An unknown movement is `notFound`.
 */
export function entryDetailPage(
  ledger: Pick<LedgerState, "entries" | "labels" | "rates" | "attachments">,
  accounts: readonly Pick<
    AccountView,
    "id" | "nickname" | "institutionId" | "currency"
  >[],
  id: string,
  back: string,
) {
  const found = ledger.entries.find((item) => item.id === id);
  if (!found) throw new ApplicationFailure("notFound");
  const entry = presentEntry(found);
  const match = transferCandidates(ledger.entries).find(
    (item) => item.outflowId === id || item.inflowId === id,
  );
  const otherId = match
    ? match.outflowId === id
      ? match.inflowId
      : match.outflowId
    : null;
  const otherFound = otherId
    ? ledger.entries.find((item) => item.id === otherId)
    : undefined;
  const other = otherFound ? presentEntry(otherFound) : null;
  return {
    entry: projectEntry(entry),
    accounts: accounts.map(
      ({ id: accountId, nickname, institutionId, currency }) => ({
        id: accountId,
        nickname,
        institutionId,
        currency,
      }),
    ),
    labels: ledger.labels.map(
      ({ id: labelId, name, type, icon, parentId }) => ({
        id: labelId,
        name,
        type,
        icon,
        parentId,
      }),
    ),
    legs: legs(entry).map((leg) => ({
      ...leg,
      converted: toPresentation(
        leg.amount,
        leg.currency,
        leg.date,
        ledger.rates,
      ),
    })),
    files: ledger.attachments
      .filter((item) => item.entryId === id)
      .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt))
      .map(({ id: fileId, fileName, contentType, size }) => ({
        id: fileId,
        fileName,
        contentType,
        size,
      })),
    match: match
      ? {
          outflowId: match.outflowId,
          inflowId: match.inflowId,
          daysApart: match.daysApart,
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
  };
}
