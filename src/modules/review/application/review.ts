import { dismissReviewNeeds } from "@/modules/transactions/commands/needs";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Balances } from "@/modules/balances/application/balances";
import type { Imports } from "@/modules/imports/application/imports";
import type { Planning } from "@/modules/planning/application/planning";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";

import { dismissSchema } from "../contracts/validation";
import { dismissReviewItem } from "../commands/review";
import { reviewCounts, reviewItems } from "../read-models/review";
import type { ReviewItem } from "../domain/review";
export {
  reviewTypes,
  type ReviewItem,
  type ReviewType,
} from "../domain/review";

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
    return reviewItems({
      state,
      summaries: await this.balances.summaries(session),
      incomplete: await this.imports.incomplete(session),
      suggestions: await this.planning.suggestions(session),
    });
  }
  async counts(session: string | undefined) {
    const items = await this.items(session);
    return reviewCounts(items);
  }
  /** "Keep both" and similar: the hypothesis closes until the underlying data changes. */
  async dismiss(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = dismissSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.ledger.changeLedger(
      context,
      (state) =>
        dismissReviewItem(state, parsed.data, {
          now: this.runtime.now(),
          newId: () => this.runtime.id(),
        }),
      { needs: dismissReviewNeeds() },
    );
  }
}
