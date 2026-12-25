import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { AccountView } from "@/modules/accounts/domain/account";
import { toPresentation } from "@/modules/currencies/domain/fx";
import {
  legs,
  normalized,
  presentEntry,
  transferCandidates,
  type Entry,
  type EntryView,
  type LedgerState,
} from "../domain/ledger";
import { ledgerQuery } from "./query";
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
      method: entry.origin.method ?? null,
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

const relatedLimit = 5;

/**
 * The latest movements of the same payee; when there is none, those of the same category in the same
 * month, and then the ones of the same account nearest in date. It says which of them it is, or null
 * for the only movement of an account.
 */
function relatedMovements(
  ledger: Pick<LedgerState, "entries" | "labels" | "rates">,
  accounts: Parameters<typeof ledgerQuery>[1],
  entry: Entry,
) {
  const others = ledger.entries.filter((item) => item.id !== entry.id);
  const listed = (entries: Entry[]) =>
    ledgerQuery(
      {
        ...ledger,
        entries: [...entries]
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, relatedLimit),
      },
      accounts,
      {},
    );
  const nameOf = (item: Entry) => normalized(item.payee || item.description);
  const name = nameOf(entry);
  const same = name ? others.filter((item) => nameOf(item) === name) : [];
  if (same.length)
    return {
      by: "payee" as const,
      name: entry.payee || entry.description,
      month: null,
      result: listed(same),
    };
  const category = ledger.labels.find((label) => label.id === entry.categoryId);
  const month = entry.date.slice(0, 7);
  const alike = category
    ? others.filter(
        (item) =>
          item.categoryId === category.id && item.date.startsWith(month),
      )
    : [];
  if (category && alike.length)
    return {
      by: "category" as const,
      name: category.name,
      month,
      result: listed(alike),
    };
  const account = accounts.find((item) => item.id === entry.accountId);
  const away = (item: Entry) =>
    Math.abs(Date.parse(item.date) - Date.parse(entry.date));
  const near = others
    .filter(
      (item) =>
        item.accountId === entry.accountId ||
        item.destinationAccountId === entry.accountId,
    )
    .sort((a, b) => away(a) - away(b) || b.date.localeCompare(a.date))
    .slice(0, relatedLimit);
  return account && near.length
    ? {
        by: "account" as const,
        name: account.nickname,
        month: null,
        result: listed(near),
      }
    : null;
}

/**
 * The movement detail: the movement with its legs in the presentation currency, its files, the
 * transfer it may pair with, and where "back" leads. An unknown movement is `notFound`.
 */
export function entryDetailPage(
  ledger: Pick<LedgerState, "entries" | "labels" | "rates" | "attachments">,
  accounts: readonly Pick<
    AccountView,
    "id" | "nickname" | "institutionId" | "currency" | "type"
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
      ({ id: accountId, nickname, institutionId, currency, type }) => ({
        id: accountId,
        nickname,
        institutionId,
        type,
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
    related: relatedMovements(ledger, accounts, found),
    backHref: transactionBackTarget(new URLSearchParams(back), accounts),
  };
}
