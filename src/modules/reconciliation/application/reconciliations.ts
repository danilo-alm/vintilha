import {
  adjustReconciliationNeeds,
  closeReconciliationNeeds,
  reconciliationNeeds,
  reopenReconciliationNeeds,
} from "@/modules/transactions/commands/needs";
import { adjustSchema, startSchema, versioned } from "../contracts/validation";
import {
  adjustmentPreview,
  latestStatements,
  reconciliationList,
  reconciliationSituation,
} from "../read-models/reconciliations";
import {
  adjustReconciliation,
  closeReconciliation,
  removeReconciliation,
  reopenReconciliation,
  startReconciliation,
} from "../commands/reconciliations";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type {
  BalanceRepository,
  StatementReader,
} from "@/modules/balances/application/balances";
import { type LedgerRepository } from "@/modules/transactions/application/ledger";
import {
  Money,
  type LedgerState,
  type Reconciliation,
} from "@/modules/transactions/domain/ledger";

export interface ReconciliationRuntime {
  id(): string;
  now(): string;
}
/** Conference of one account and period against the bank's balance (RF-04). */
export class Reconciliations implements StatementReader {
  constructor(
    private readonly access: IdentityAccess,
    private readonly ledger: LedgerRepository,
    private readonly balances: BalanceRepository,
    private readonly accounts: AccountRepository,
    private readonly runtime: ReconciliationRuntime,
  ) {}
  /** Clock and new ids for the shared commands. */
  private context() {
    return { now: this.runtime.now(), newId: () => this.runtime.id() };
  }
  async latestStatements(
    context: Parameters<StatementReader["latestStatements"]>[0],
  ) {
    const { reconciliations } = await this.ledger.readLedger(context);
    return latestStatements(reconciliations);
  }
  private async situation(
    session: string | undefined,
    state: LedgerState,
    item: Reconciliation,
  ) {
    const context = await this.access.authorize(session, "balances:read");
    const reference =
      (await this.balances.list(context)).find(
        (ref) => ref.accountId === item.accountId,
      ) ?? null;
    return reconciliationSituation(state.entries, item, reference);
  }
  async list(session: string | undefined, accountId?: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.ledger.readLedger(context);
    const balancesContext = await this.access.authorize(
      session,
      "balances:read",
    );
    return reconciliationList(
      state,
      await this.balances.list(balancesContext),
      accountId,
    );
  }
  async get(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.ledger.readLedger(context);
    const item = state.reconciliations.find((r) => r.id === id);
    if (!item) throw new ApplicationFailure("notFound");
    return { ...item, ...(await this.situation(session, state, item)) };
  }
  async start(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = startSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    if (!(await this.accounts.find(accountContext, parsed.data.accountId)))
      throw new ApplicationFailure("notFound");
    return this.ledger.changeLedger(
      context,
      (state) => startReconciliation(state, parsed.data, this.context()),
      { needs: reconciliationNeeds() },
    );
  }
  /** What the adjustment would do. Nothing is written; the user reads this before confirming. */
  async adjustmentPreview(session: string | undefined, id: string) {
    const preview = adjustmentPreview(await this.get(session, id));
    if (!preview) throw new ApplicationFailure("conflict");
    return preview;
  }
  /**
   * Records the difference as an explicit adjustment with a justification and origin. It is never
   * created automatically, because that would hide missing data.
   */
  async adjust(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = adjustSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const preview = await this.adjustmentPreview(session, id);
    if (new Money(preview.amount).isZero())
      throw new ApplicationFailure("invalid");
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const detail = await this.get(session, id);
    const account = await this.accounts.find(accountContext, detail.accountId);
    if (!account) throw new ApplicationFailure("notFound");
    return this.ledger.changeLedger(
      context,
      (state) =>
        adjustReconciliation(
          state,
          {
            id,
            version: parsed.data.version,
            justification: parsed.data.justification,
            preview,
            currency: account.currency,
            tenantId: context.tenantId,
          },
          this.context(),
        ),
      { needs: adjustReconciliationNeeds() },
    );
  }
  /** Only closes with zero difference and no pending movement; records become protected. */
  async close(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = versioned.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const detail = await this.get(session, id);
    if (!detail.canClose) throw new ApplicationFailure("conflict");
    // Rechecked under the tenant lock: a concurrent edit may have changed the picture.
    return this.ledger.changeLedger(
      context,
      (state) =>
        closeReconciliation(
          state,
          {
            id,
            version: parsed.data.version,
            seenIds: detail.movements.map((entry) => entry.id),
          },
          this.context(),
        ),
      { needs: closeReconciliationNeeds({ id }) },
    );
  }
  async reopen(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = versioned.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.ledger.changeLedger(
      context,
      (state) =>
        reopenReconciliation(state, { id, version: parsed.data.version }),
      { needs: reopenReconciliationNeeds({ id }) },
    );
  }
  async remove(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.ledger.changeLedger(
      context,
      (state) => removeReconciliation(state, { id }),
      { needs: reconciliationNeeds() },
    );
  }
}
