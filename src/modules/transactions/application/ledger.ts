import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import {
  type EntryDetails,
  type LedgerState,
  type RemovedEntry,
  presentEntry,
  openTransferCandidates,
  sameText,
  type PaymentMethod,
} from "../domain/ledger";
import {
  batchApplySchema,
  batchPreviewSchema,
  createSchema,
  editSchema,
  filtersSchema,
  labelSchema,
  starterLabelsSchema,
  rateSchema,
  removeSchema,
  restoreSchema,
  ruleSchema,
  transferLinkSchema,
  viewSchema,
} from "../contracts/validation";
import { z } from "zod";
import {
  applyBatch,
  applyRuleToHistory,
  categoriesForImport,
  importConnectedEntry,
  pairConnectedTransfers,
  settleConnectedPayments,
  insertEntry,
  linkTransfer,
  removeEntry,
  removeLabel,
  removeRate,
  removeRule,
  removeView,
  restoreEntry,
  addStarterLabels,
  saveLabel,
  saveRate,
  saveRule,
  saveView,
  undoBatch,
  unlinkTransfer,
  updateEntry,
} from "../commands/ledger";

import { checkEntryAccounts } from "../commands/movement";
import {
  applyBatchNeeds,
  insertEntryNeeds,
  linkTransferNeeds,
  rateNeeds,
  removeEntryNeeds,
  removeLabelNeeds,
  removeRuleNeeds,
  saveLabelNeeds,
  saveRuleNeeds,
  undoBatchNeeds,
  unlinkTransferNeeds,
  updateEntryNeeds,
  viewNeeds,
  type LedgerNeeds,
} from "../commands/needs";
import { movementCsv } from "../domain/export";
import { ledgerQuery } from "../read-models/query";
import { rulesInOrder } from "../read-models/organization";
import { ratesInOrder } from "@/modules/currencies/read-models/rates";
import { batchPreview, ruleImpact } from "../read-models/previews";

export { entryCapacity } from "../commands/ledger";
export { detailsOf } from "../domain/ledger";

export interface LedgerRepository {
  /** `range` lets storage skip entries (and their decryption) outside an inclusive date window. */
  readLedger(
    context: AccessContext,
    range?: { from?: string; to?: string },
    /** Import batches are heavy and read only on their own screens. */
    include?: readonly "imports"[],
  ): Promise<LedgerState>;
  // Synchronous mutation of an isolated copy; publish all or nothing. No awaited writes inside.
  changeLedger<T>(
    context: AccessContext,
    change: (state: LedgerState, removed: RemovedEntry | null) => T,
    options?: {
      /** Also hands `change` the tombstone of this entry, when the tenant has one. */
      removedEntryId?: string;
      /** What the command reads, so storage opens only that. Absent: the whole ledger. */
      needs?: LedgerNeeds;
    },
  ): Promise<T>;
}
/** A module whose commands also write movements: both commit or roll back together. */
export interface ChangesWithLedger<S> {
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: S, ledger: LedgerState) => T,
    /** What the command reads in the ledger, known from the module's state. Absent: all of it. */
    needs?: LedgerNeeds | ((state: S) => LedgerNeeds),
  ): Promise<T>;
}
export interface LedgerRuntime {
  id(): string;
  now(): string;
}
export class Ledger {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: LedgerRepository,
    private readonly accounts: AccountRepository,
    private readonly runtime: LedgerRuntime,
  ) {}
  /** Clock and new ids for the shared commands. */
  private context() {
    return { now: this.runtime.now(), newId: () => this.runtime.id() };
  }
  async labels(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return (await this.repository.readLedger(context)).labels;
  }
  async saveLabel(
    session: string | undefined,
    input: unknown,
    id?: string,
    version?: number,
  ) {
    const context = await this.access.authorize(session, "ledger:write");
    if (id && (!Number.isSafeInteger(version) || version! < 1))
      throw new ApplicationFailure("invalid");
    const parsed = labelSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const data = parsed.data;
    return this.repository.changeLedger(
      context,
      (state) => saveLabel(state, { id, version, data }, this.context()),
      { needs: saveLabelNeeds() },
    );
  }
  async addStarterLabels(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = starterLabelsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => addStarterLabels(state, parsed.data.locale, this.context()),
      { needs: saveLabelNeeds() },
    );
  }
  private async accountReferences(
    session: string | undefined,
    details: EntryDetails,
  ) {
    const context = await this.access.authorize(session, "accounts:read");
    checkEntryAccounts(await this.accounts.list(context), details);
  }
  async inspectConnected(
    session: string | undefined,
    candidates: readonly {
      externalId: string;
      amount: string | null;
      date: string;
      description: string;
      statement?: string;
      status: "posted" | "pending";
    }[],
  ) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.repository.readLedger(context);
    const listed = new Set(candidates.map((c) => c.externalId));
    return Object.fromEntries(
      candidates.map((candidate) => {
        const existing = state.entries.find(
          (e) => e.origin.externalId === candidate.externalId,
        );
        const stateName = existing
          ? existing.amount === candidate.amount &&
            existing.status === candidate.status
            ? "duplicates"
            : existing.ruleExempt || existing.reconciliationId
              ? "manual-conflict"
              : "update"
          : state.entries.some(
                (e) =>
                  !listed.has(e.origin.externalId ?? "") &&
                  e.date === candidate.date &&
                  e.amount === candidate.amount &&
                  sameText(e, candidate.description, candidate.statement),
              )
            ? "review"
            : "create";
        return [
          candidate.externalId,
          stateName as
            "duplicates" | "review" | "manual-conflict" | "update" | "create",
        ];
      }),
    );
  }
  /** Shared application import: validates references, applies rules and preserves manual revisions. */
  async importConnected(
    session: string | undefined,
    inputs: readonly {
      requestId: string;
      externalId: string;
      connectionId: string;
      resourceId: string;
      institutionId: string;
      consultedAt: string;
      details: EntryDetails;
      suggestedCategoryId?: string | null;
      bankCategory?: string | null;
      statement?: string;
      method?: PaymentMethod | null;
    }[],
  ): Promise<("created" | "updated" | "duplicates" | "review")[]> {
    if (!inputs.length) return [];
    const accounts = await this.accounts.list(
      await this.access.authorize(session, "accounts:read"),
    );
    const lines = inputs.map((input) => {
      const parsed = createSchema.safeParse({
        requestId: input.requestId,
        details: input.details,
      });
      if (!parsed.success) throw new ApplicationFailure("invalid");
      const details = parsed.data.details as EntryDetails;
      checkEntryAccounts(accounts, details);
      return { ...input, details };
    });
    const context = await this.access.authorize(session, "ledger:write");
    const outcomes = await this.repository.changeLedger(context, (state) =>
      lines.map((line) =>
        importConnectedEntry(
          state,
          { ...line, tenantId: context.tenantId },
          this.context(),
        ),
      ),
    );
    // Only stored movements are joined: the end that leaves the list keeps its row and its request,
    // so it never comes back. If this step fails, the next import joins them.
    if (lines.some((line) => line.details.kind === "adjustment"))
      await this.repository.changeLedger(context, (state) =>
        pairConnectedTransfers(state, this.context()),
      );
    return outcomes;
  }
  /** Which payments of a card statement an account here already shows, now marked as such. */
  async settleConnectedPayments(
    session: string | undefined,
    input: Parameters<typeof settleConnectedPayments>[1],
  ) {
    if (!input.payments.length) return [];
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) =>
      settleConnectedPayments(state, input, this.context()),
    );
  }
  /** Categories an import may use, by subject. */
  async categoriesForImport(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) =>
      categoriesForImport(state, this.context()),
    );
  }
  async create(session: string | undefined, input: unknown) {
    const prepared = await this.prepareInsert(session, input);
    return this.repository.changeLedger(prepared.context, prepared.apply, {
      needs: prepared.needs,
    });
  }
  /** Validated cash movement applied by a cross-module unit of work, never a separate commit. */
  async prepareReimbursement(session: string | undefined, input: unknown) {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success || parsed.data.details.kind !== "reimbursement")
      throw new ApplicationFailure("invalid");
    return this.prepareInsert(session, input);
  }
  private async prepareInsert(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId } = parsed.data;
    const details = parsed.data.details as EntryDetails;
    await this.accountReferences(session, details);
    const apply = (state: LedgerState) =>
      insertEntry(
        state,
        { tenantId: context.tenantId, requestId, details, payment: null },
        this.context(),
      );
    return {
      context,
      apply,
      clock: this.context(),
      needs: insertEntryNeeds({ requestId, payment: null }),
    };
  }
  async update(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = editSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, details: provided, confirmReconciled } = parsed.data;
    await this.accountReferences(session, provided as EntryDetails);
    return this.repository.changeLedger(
      context,
      (state) =>
        updateEntry(
          state,
          {
            id,
            version,
            details: provided as EntryDetails,
            confirmReconciled,
          },
          this.context(),
        ),
      { needs: updateEntryNeeds({ id }) },
    );
  }
  /**
   * Removes a typing mistake. The row stays as a tombstone (nothing is physically erased), so
   * balances, faturas and analyses stop counting it at once. Conciliated records ask confirmation.
   */
  async remove(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = removeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => removeEntry(state, { id, ...parsed.data }),
      { needs: removeEntryNeeds({ id }) },
    );
  }
  /** Undo of `remove`. The tombstone is looked up inside the tenant, so a foreign id is not found. */
  async restore(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = restoreSchema.safeParse(input);
    if (!parsed.success || !z.uuid().safeParse(id).success)
      throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state, removed) =>
        restoreEntry(state, { id, version: parsed.data.version }, removed),
      { removedEntryId: id },
    );
  }
  async get(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const entry = (await this.repository.readLedger(context)).entries.find(
      (item) => item.id === id,
    );
    if (!entry) throw new ApplicationFailure("notFound");
    return presentEntry(entry);
  }
  async query(session: string | undefined, input: unknown = {}) {
    const context = await this.access.authorize(session, "ledger:read");
    const parsed = filtersSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const f = parsed.data;
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = await this.accounts.list(accountContext);
    // Storage skips entries outside the requested dates before decrypting anything.
    const state = await this.repository.readLedger(context, {
      from: f.from,
      to: f.to,
    });
    return ledgerQuery(state, accounts, f);
  }
  async exportCsv(session: string | undefined, input: unknown = {}) {
    const result = await this.query(session, input);
    const context = await this.access.authorize(session, "accounts:read");
    const accounts = await this.accounts.list(context);
    return movementCsv({
      entries: result.entries,
      movements: [...result.evidence, ...result.pending, ...result.unconverted],
      labels: await this.labels(session),
      accounts: new Map(
        accounts.map((account) => [account.id, account.nickname]),
      ),
      filters: result.filters,
      generatedAt: this.runtime.now(),
    });
  }

  // ---- categories and tags ----
  /** A label in use cannot silently disappear from history: it needs an explicit replacement. */
  async removeLabel(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = z
      .object({
        version: z.number().int().positive(),
        replacementId: z.string().uuid().nullable().optional(),
      })
      .strict()
      .safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, replacementId = null } = parsed.data;
    return this.repository.changeLedger(
      context,
      (state) =>
        removeLabel(state, { id, version, replacementId }, this.context()),
      { needs: removeLabelNeeds({ id }) },
    );
  }
  // ---- batch editing ----
  /** Shows previous and next values of every selected record before anything is written. */
  async batchPreview(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:read");
    const parsed = batchPreviewSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return batchPreview(await this.repository.readLedger(context), parsed.data);
  }
  /** All or nothing: one stale version or foreign id rejects the whole selection. */
  async batchApply(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = batchApplySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => applyBatch(state, parsed.data, this.context()),
      { needs: applyBatchNeeds(parsed.data) },
    );
  }
  /** Undo refuses to run over later edits: it never overwrites a newer correction. */
  async batchUndo(session: string | undefined, batchId: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(
      context,
      (state) => undoBatch(state, { batchId }, this.context()),
      { needs: undoBatchNeeds({ batchId }) },
    );
  }

  // ---- rules ----
  async rules(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return rulesInOrder((await this.repository.readLedger(context)).rules);
  }
  async saveRule(
    session: string | undefined,
    input: unknown,
    id?: string,
    version?: number,
  ) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = ruleSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) =>
        saveRule(state, { id, version, data: parsed.data }, this.context()),
      { needs: saveRuleNeeds() },
    );
  }
  async removeRule(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(
      context,
      (state) => removeRule(state, { id }),
      { needs: removeRuleNeeds() },
    );
  }
  async ruleImpact(session: string | undefined, ruleId: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.repository.readLedger(context);
    return ruleImpact(state, ruleId);
  }
  async applyRuleToHistory(session: string | undefined, ruleId: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) =>
      applyRuleToHistory(state, { ruleId }, this.context()),
    );
  }

  // ---- saved views ----
  async views(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return (await this.repository.readLedger(context)).views.sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }
  async saveView(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = viewSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => saveView(state, parsed.data, this.context()),
      { needs: viewNeeds() },
    );
  }
  async removeView(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(
      context,
      (state) => removeView(state, { id }),
      { needs: viewNeeds() },
    );
  }

  // ---- own transfers ----
  async transferMatches(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return openTransferCandidates(await this.repository.readLedger(context));
  }
  /**
   * Associates an outflow and an inflow as one transfer. The inflow leaves the active list but is
   * kept inside the operation, so the association can be undone with every field intact.
   */
  async linkTransfer(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = transferLinkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => linkTransfer(state, parsed.data, this.context()),
      { needs: linkTransferNeeds(parsed.data) },
    );
  }
  async unlinkTransfer(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(
      context,
      (state) =>
        unlinkTransfer(
          state,
          { id, tenantId: context.tenantId },
          this.context(),
        ),
      { needs: unlinkTransferNeeds({ id }) },
    );
  }

  // ---- exchange rates ----
  async rates(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return ratesInOrder((await this.repository.readLedger(context)).rates);
  }
  async saveRate(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = rateSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(
      context,
      (state) => saveRate(state, parsed.data, this.context()),
      { needs: rateNeeds() },
    );
  }
  async removeRate(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(
      context,
      (state) => removeRate(state, { id }),
      { needs: rateNeeds() },
    );
  }
}
