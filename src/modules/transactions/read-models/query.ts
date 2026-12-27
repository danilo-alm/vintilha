import {
  Money,
  entryParts,
  evidenceOf,
  indicatorEvidence,
  isCategorized,
  presentEntry,
  summarize,
  topMerchants,
  transferBoundaryOf,
  type Evidence,
  type LedgerState,
} from "../domain/ledger";
import { categoryGroups, parentsOf, subtree } from "../domain/categories";
import { movementCharts } from "../domain/charts";
import { toPresentation } from "@/modules/currencies/domain/fx";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { uncategorizedCategory, type Filters } from "../contracts/validation";

/**
 * The movements screen for a set of filters: the matching entries, the account legs that count in
 * the totals, charts and merchants. Foreign legs without a known rate are kept apart, never added
 * as if the currencies were equal. Unknown accounts or labels are `notFound`.
 */
export function ledgerQuery(
  state: Pick<LedgerState, "entries" | "labels" | "rates">,
  accounts: readonly {
    id: string;
    institutionId: string | null;
    nickname: string;
  }[],
  f: Filters,
) {
  if (f.accountId && !accounts.some((a) => a.id === f.accountId))
    throw new ApplicationFailure("notFound");
  if (f.accountIds?.some((id) => !accounts.some((a) => a.id === id)))
    throw new ApplicationFailure("notFound");
  if (
    f.categoryId &&
    f.categoryId !== uncategorizedCategory &&
    !state.labels.some(
      (label) => label.id === f.categoryId && label.type === "category",
    )
  )
    throw new ApplicationFailure("notFound");
  if (
    f.tagId &&
    !state.labels.some((label) => label.id === f.tagId && label.type === "tag")
  )
    throw new ApplicationFailure("notFound");
  const selected = new Set(
    accounts
      .filter(
        (a) =>
          (!f.accountId || a.id === f.accountId) &&
          (!f.accountIds || f.accountIds.includes(a.id)) &&
          (!f.institutionId || a.institutionId === f.institutionId),
      )
      .map((a) => a.id),
  );
  // Looking at a category is looking at everything inside it.
  const within =
    f.categoryId && f.categoryId !== uncategorizedCategory
      ? subtree(f.categoryId, parentsOf(state.labels))
      : new Set<string>();
  const groupOf = categoryGroups(state.labels, f.categoryId);
  const grouped = (id: string | null) => {
    const categoryId = groupOf(id);
    return {
      categoryId,
      name: state.labels.find((label) => label.id === categoryId)?.name ?? null,
    };
  };
  const evidence: Evidence[] = [],
    pending: Evidence[] = [],
    unconverted: Evidence[] = [];
  const entries = state.entries
    .filter((entry) => {
      if (
        (f.kind && entry.kind !== f.kind) ||
        (f.status && entry.status !== f.status) ||
        (f.categoryId &&
          (f.categoryId === uncategorizedCategory
            ? isCategorized(entry) ||
              (entry.kind !== "income" && entry.kind !== "expense") ||
              !!entry.cardPayment
            : !entryParts(entry).some(
                (part) => !!part.categoryId && within.has(part.categoryId),
              ))) ||
        (f.origin && entry.origin.type !== f.origin) ||
        (f.tagId && !entry.tagIds.includes(f.tagId)) ||
        (f.min && new Money(entry.amount).lt(f.min)) ||
        (f.max && new Money(entry.amount).gt(f.max))
      )
        return false;
      const haystack = [
        entry.description,
        entry.payee,
        entry.notes,
        entry.origin.original.description,
      ]
        .join(" ")
        .toLocaleLowerCase("pt-BR");
      if (f.q && !haystack.includes(f.q.toLocaleLowerCase("pt-BR")))
        return false;
      const { known, unconverted: withoutRate } = evidenceOf(
        entry,
        (leg) =>
          selected.has(leg.accountId) &&
          (!f.from || leg.date >= f.from) &&
          (!f.to || leg.date <= f.to),
        state.rates,
      );
      (entry.status === "posted" ? evidence : pending).push(...known);
      if (entry.status === "posted") unconverted.push(...withoutRate);
      return known.length + withoutRate.length > 0;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return {
    entries: entries.map(presentEntry),
    evidence,
    pending,
    totals: summarize(evidence),
    breakdown: indicatorEvidence(evidence),
    charts: movementCharts(
      evidence,
      new Map(entries.map((entry) => [entry.id, grouped(entry.categoryId)])),
      new Map(
        entries
          .filter((entry) => entry.splits?.length)
          .map((entry) => [
            entry.id,
            entry.splits!.map((part) => ({
              ...grouped(part.categoryId),
              share: new Money(part.amount).div(entry.amount).toString(),
            })),
          ]),
      ),
    ),
    // Only what has a known value in the presentation currency can be ranked together.
    merchants: topMerchants(
      entries.flatMap((entry) => {
        const value = toPresentation(
          entry.amount,
          entry.currency,
          entry.date,
          state.rates,
        ).value;
        return value === null ? [] : [{ ...entry, amount: value }];
      }),
    ),
    /** Foreign legs without a known rate: shown apart, never summed as equivalent. */
    unconverted,
    transferBoundary: transferBoundaryOf(evidence),
    coverage: "partial-synthetic" as const,
    currency: "BRL" as const,
    basis: "posted-account-movements" as const,
    rates: state.rates,
    accountIds: [...selected],
    accountNames: accounts
      .filter((a) => selected.has(a.id))
      .map((a) => a.nickname),
    filters: f,
  };
}
