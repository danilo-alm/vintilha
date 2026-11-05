import { z } from "zod";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Balances } from "@/modules/balances/application/balances";
import type { Imports } from "@/modules/imports/application/imports";
import type { Planning } from "@/modules/planning/application/planning";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import {
  duplicateCandidates,
  isCategorized,
  transferCandidates,
  type Dismissal,
  type Entry,
} from "@/modules/transactions/domain/ledger";

export const reviewTypes = [
  "uncategorized",
  "transfer-match",
  "balance-difference",
  "possible-duplicate",
  "import-incomplete",
  "recurrence-suggestion",
] as const;
export type ReviewType = (typeof reviewTypes)[number];
export interface ReviewItem {
  key: string;
  type: ReviewType;
  signature: string;
  /** Entries this item is about, with the fields the decision needs. */
  entries: Pick<
    Entry,
    | "id"
    | "version"
    | "date"
    | "amount"
    | "currency"
    | "description"
    | "payee"
    | "accountId"
    | "kind"
  >[];
  detail: Record<string, string | number | null>;
}
const dismissSchema = z
  .object({ key: z.string().min(1).max(400), signature: z.string().max(400) })
  .strict();
const brief = ({
  id,
  version,
  date,
  amount,
  currency,
  description,
  payee,
  accountId,
  kind,
}: Entry) => ({
  id,
  version,
  date,
  amount,
  currency,
  description,
  payee,
  accountId,
  kind,
});

/** One queue for what needs a human decision (RF-04). Each item resolves where it belongs. */
export class Review {
  constructor(
    private readonly access: IdentityAccess,
    private readonly ledger: LedgerRepository,
    private readonly balances: Balances,
    private readonly imports: Imports,
    private readonly planning: Planning,
    private readonly runtime: { id(): string; now(): string },
  ) {}
  async items(session: string | undefined): Promise<ReviewItem[]> {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.ledger.readLedger(context);
    const byId = new Map(state.entries.map((entry) => [entry.id, entry]));
    const items: ReviewItem[] = [];
    for (const entry of state.entries)
      if (
        (entry.kind === "income" || entry.kind === "expense") &&
        !entry.cardPayment &&
        !isCategorized(entry)
      )
        items.push({
          key: `uncategorized:${entry.id}`,
          type: "uncategorized",
          signature: "",
          entries: [brief(entry)],
          detail: {},
        });
    for (const match of transferCandidates(state.entries))
      items.push({
        key: `transfer:${match.outflowId}:${match.inflowId}`,
        type: "transfer-match",
        signature: "",
        entries: [
          brief(byId.get(match.outflowId)!),
          brief(byId.get(match.inflowId)!),
        ],
        detail: { daysApart: match.daysApart },
      });
    for (const duplicate of duplicateCandidates(state.entries))
      items.push({
        key: duplicate.key,
        type: "possible-duplicate",
        signature: "",
        entries: duplicate.entryIds.map((id) => brief(byId.get(id)!)),
        detail: { hypothesis: duplicate.hypothesis },
      });
    for (const summary of await this.balances.summaries(session)) {
      const difference = summary.statement?.difference;
      if (difference && Number(difference) !== 0)
        items.push({
          key: `balance:${summary.accountId}:${summary.statement!.date}`,
          type: "balance-difference",
          signature: difference,
          entries: [],
          detail: {
            accountId: summary.accountId,
            date: summary.statement!.date,
            difference,
          },
        });
      else if (summary.movementsBeforeReference > 0 && summary.reference)
        items.push({
          key: `before-reference:${summary.accountId}`,
          type: "balance-difference",
          signature: String(summary.movementsBeforeReference),
          entries: [],
          detail: {
            accountId: summary.accountId,
            date: summary.reference.date,
            difference: null,
            movements: summary.movementsBeforeReference,
          },
        });
    }
    for (const batch of await this.imports.incomplete(session))
      items.push({
        key: `import:${batch.id}`,
        type: "import-incomplete",
        signature: String(batch.rejected),
        entries: [],
        detail: {
          batchId: batch.id,
          fileName: batch.fileName,
          rejected: batch.rejected,
        },
      });
    for (const suggestion of await this.planning.suggestions(session))
      items.push({
        key: `recurrence:${suggestion.key}`,
        type: "recurrence-suggestion",
        signature: suggestion.signature,
        entries: [],
        detail: {
          name: suggestion.name,
          amount: suggestion.amount,
          count: suggestion.count,
        },
      });
    const dismissed = new Map(
      state.dismissals.map((item) => [item.key, item.signature]),
    );
    return items.filter((item) => dismissed.get(item.key) !== item.signature);
  }
  async counts(session: string | undefined) {
    const items = await this.items(session);
    const byType = Object.fromEntries(
      reviewTypes.map((type) => [
        type,
        items.filter((item) => item.type === type).length,
      ]),
    ) as Record<ReviewType, number>;
    return { total: items.length, byType };
  }
  /** "Keep both" and similar: the hypothesis closes until the underlying data changes. */
  async dismiss(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = dismissSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.ledger.changeLedger(context, (state) => {
      const previous = state.dismissals.find(
        (item) => item.key === parsed.data.key,
      );
      if (previous) {
        previous.signature = parsed.data.signature;
        return previous;
      }
      const dismissal: Dismissal = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        recordedAt: this.runtime.now(),
      };
      state.dismissals.push(dismissal);
      return dismissal;
    });
  }
}
