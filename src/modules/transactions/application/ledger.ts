import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import {
  type EntryDetails,
  type EntrySplit,
  type Entry,
  type LedgerState,
  type Label,
  type Evidence,
  type Rule,
  type SavedView,
  Money,
  applyRule,
  entryParts,
  evidenceOf,
  isCategorized,
  matchingRule,
  presentEntry,
  summarize,
  indicatorEvidence,
  topMerchants,
  transferCandidates,
} from "../domain/ledger";
import {
  batchApplySchema,
  batchPreviewSchema,
  createSchema,
  editSchema,
  filtersSchema,
  labelSchema,
  rateSchema,
  removeSchema,
  ruleSchema,
  transferLinkSchema,
  uncategorizedCategory,
  viewSchema,
} from "../contracts/validation";
import { z } from "zod";
import { defaultLabelIcon } from "../domain/label-icon";

import { movementCharts } from "../domain/charts";
import { movementCsv } from "../domain/export";
import { toPresentation, type FxRate } from "@/modules/currencies/domain/fx";

/** Entries a tenant can hold while every read still loads them; imports need real history. */
export const entryCapacity = 20000;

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
    change: (state: LedgerState) => T,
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
    return this.repository.changeLedger(context, (state) => {
      const previous = id
        ? state.labels.find((item) => item.id === id)
        : undefined;
      if (id && !previous) throw new ApplicationFailure("notFound");
      if (previous && previous.version !== version)
        throw new ApplicationFailure("conflict");
      if (previous && previous.type !== data.type)
        throw new ApplicationFailure("invalid");
      if (
        state.labels.some(
          (item) =>
            item.id !== id &&
            item.type === data.type &&
            item.name.toLowerCase() === data.name.toLowerCase(),
        )
      )
        throw new ApplicationFailure("conflict");
      let parent = data.parentId;
      const seen = new Set(id ? [id] : []);
      while (parent) {
        if (seen.has(parent)) throw new ApplicationFailure("invalid");
        seen.add(parent);
        const label = state.labels.find(
          (item) => item.id === parent && item.type === "category",
        );
        if (!label) throw new ApplicationFailure("notFound");
        parent = label.parentId;
      }
      if (!id && state.labels.length >= 200)
        throw new ApplicationFailure("capacity");
      const label: Label = {
        ...data,
        icon: data.icon ?? previous?.icon ?? defaultLabelIcon(data.type),
        id: id ?? this.runtime.id(),
        version: (previous?.version ?? 0) + 1,
      };
      state.labels = [...state.labels.filter((item) => item.id !== id), label];
      return label;
    });
  }
  private references(state: LedgerState, details: EntryDetails) {
    if (
      details.categoryId &&
      !state.labels.some(
        (item) => item.id === details.categoryId && item.type === "category",
      )
    )
      throw new ApplicationFailure("notFound");
    if (
      details.tagIds.some(
        (id) =>
          !state.labels.some((item) => item.id === id && item.type === "tag"),
      )
    )
      throw new ApplicationFailure("notFound");
    for (const part of details.splits ?? [])
      if (
        part.categoryId &&
        !state.labels.some(
          (item) => item.id === part.categoryId && item.type === "category",
        )
      )
        throw new ApplicationFailure("notFound");
  }
  /** Parts get a stable id; validation guarantees they add up to the amount. */
  private withSplitIds<T extends EntryDetails>(details: T): T {
    if (!details.splits) return details;
    return {
      ...details,
      splits: details.splits.map((part): EntrySplit => ({
        ...part,
        id: part.id ?? this.runtime.id(),
      })),
    };
  }
  /** Manual choices always win: a rule only fills what the user left empty. */
  private applyRules<T extends EntryDetails>(state: LedgerState, details: T) {
    const rule = matchingRule(state.rules, details);
    return rule
      ? { details: applyRule(rule, details) as T, ruleId: rule.id }
      : { details, ruleId: null };
  }
  private async accountReferences(
    session: string | undefined,
    details: EntryDetails,
  ) {
    const context = await this.access.authorize(session, "accounts:read");
    for (const id of [details.accountId, details.destinationAccountId].filter(
      Boolean,
    ) as string[]) {
      const account = await this.accounts.find(context, id);
      if (!account) throw new ApplicationFailure("notFound");
      const expected =
        id === details.destinationAccountId
          ? (details.destinationCurrency ?? details.currency)
          : details.currency;
      if (account.currency !== expected)
        throw new ApplicationFailure("invalid");
    }
  }
  async inspectConnected(
    session: string | undefined,
    candidates: readonly {
      externalId: string;
      amount: string | null;
      date: string;
      description: string;
      status: "posted" | "pending";
    }[],
  ) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.repository.readLedger(context);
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
                  e.date === candidate.date &&
                  e.amount === candidate.amount &&
                  e.description === candidate.description,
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
    input: {
      requestId: string;
      externalId: string;
      connectionId: string;
      resourceId: string;
      institutionId: string;
      consultedAt: string;
      details: EntryDetails;
    },
  ): Promise<"created" | "updated" | "duplicates" | "review"> {
    const parsed = createSchema.safeParse({
      requestId: input.requestId,
      details: input.details,
    });
    if (!parsed.success) throw new ApplicationFailure("invalid");
    input = { ...input, details: parsed.data.details as EntryDetails };
    await this.accountReferences(session, input.details);
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      const request = state.requests[input.requestId];
      const existing = state.entries.find(
        (e) => e.origin.externalId === input.externalId,
      );
      if (request && !existing) return "review"; // A local deletion must never be resurrected.
      if (existing) {
        if (existing.accountId !== input.details.accountId) return "review";
        const before = existing.origin.original;
        if (existing.ruleExempt || existing.reconciliationId) {
          return before.amount === input.details.amount &&
            before.status === input.details.status
            ? "duplicates"
            : "review";
        }
        let changed = false;
        for (const key of ["amount", "date", "status"] as const) {
          if (
            existing[key] === before[key] &&
            existing[key] !== input.details[key]
          ) {
            Object.assign(existing, { [key]: input.details[key] });
            changed = true;
          }
        }
        if (!changed) return "duplicates";
        existing.origin.original = structuredClone(input.details);
        existing.origin.consultedAt = input.consultedAt;
        existing.version += 1;
        existing.history.push({
          version: existing.version,
          recordedAt: this.runtime.now(),
          details: structuredClone(detailsOf(existing)),
        });
        return "updated";
      }
      // A possible manual/file duplicate needs a decision; do not merge by amount alone.
      if (
        state.entries.some(
          (e) =>
            e.accountId === input.details.accountId &&
            e.date === input.details.date &&
            e.amount === input.details.amount &&
            e.description === input.details.description,
        )
      )
        return "review";
      if (state.entries.length >= entryCapacity)
        throw new ApplicationFailure("capacity");
      const { details, ruleId } = this.applyRules(state, input.details);
      this.references(state, details);
      const recordedAt = this.runtime.now();
      const entry: Entry = {
        ...details,
        id: this.runtime.id(),
        tenantId: context.tenantId,
        version: 1,
        ruleId,
        origin: {
          type: "import",
          recordedAt,
          original: structuredClone(input.details),
          externalId: input.externalId,
          connectionId: input.connectionId,
          resourceId: input.resourceId,
          institutionId: input.institutionId,
          consultedAt: input.consultedAt,
        },
        history: [
          { version: 1, recordedAt, details: structuredClone(details) },
        ],
      };
      state.entries.push(entry);
      state.requests[input.requestId] = {
        entryId: entry.id,
        fingerprint: input.externalId,
      };
      return "created";
    });
  }
  async create(session: string | undefined, input: unknown) {
    return this.insert(session, input, null);
  }
  /** Used by the cards module only; the public schema never accepts `cardPayment`. */
  async createCardPayment(
    session: string | undefined,
    input: unknown,
    payment: { cardId: string; cycle: string; invoiceTotal: string },
  ) {
    return this.insert(session, input, payment);
  }
  private async insert(
    session: string | undefined,
    input: unknown,
    payment: { cardId: string; cycle: string; invoiceTotal: string } | null,
  ) {
    const prepared = await this.prepareInsert(session, input, payment);
    return this.repository.changeLedger(prepared.context, prepared.apply);
  }
  /** Validated cash movement applied by a cross-module unit of work, never a separate commit. */
  async prepareReimbursement(session: string | undefined, input: unknown) {
    const parsed = createSchema.safeParse(input);
    if (!parsed.success || parsed.data.details.kind !== "reimbursement")
      throw new ApplicationFailure("invalid");
    return this.prepareInsert(session, input, null);
  }
  private async prepareInsert(
    session: string | undefined,
    input: unknown,
    payment: { cardId: string; cycle: string; invoiceTotal: string } | null,
  ) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, details: plain } = parsed.data;
    if (
      payment &&
      (plain.kind !== "expense" ||
        plain.categoryId !== null ||
        plain.status !== "posted")
    )
      throw new ApplicationFailure("invalid");
    const provided = payment
      ? {
          ...plain,
          cardPayment: { cardId: payment.cardId, cycle: payment.cycle },
        }
      : plain;
    await this.accountReferences(session, provided as EntryDetails);
    const apply = (state: LedgerState) => {
      const fingerprint = JSON.stringify(provided);
      const previous = state.requests[requestId];
      if (previous) {
        const existing = state.entries.find(
          (item) => item.id === previous.entryId,
        );
        // A retried request after the entry was removed must not bring it back.
        if (previous.fingerprint !== fingerprint || !existing)
          throw new ApplicationFailure("conflict");
        return presentEntry(existing);
      }
      const { details, ruleId } = this.applyRules(
        state,
        this.withSplitIds(provided as EntryDetails),
      );
      this.references(state, details);
      if (payment) {
        // Atomic under the tenant lock: payments never exceed what the invoice owes.
        const paid = state.entries
          .filter(
            (item) =>
              item.cardPayment?.cardId === payment.cardId &&
              item.cardPayment.cycle === payment.cycle &&
              item.status === "posted",
          )
          .reduce((sum, item) => sum.plus(item.amount), new Money(0));
        if (paid.plus(details.amount).gt(payment.invoiceTotal))
          throw new ApplicationFailure("invalid");
      }
      if (state.entries.length >= entryCapacity)
        throw new ApplicationFailure("capacity");
      const recordedAt = this.runtime.now();
      const entry: Entry = {
        ...details,
        id: this.runtime.id(),
        tenantId: context.tenantId,
        version: 1,
        ruleId,
        origin: {
          type: "manual" as const,
          recordedAt,
          // What the user or source gave, before any rule: the original stays traceable (RF-02).
          original: structuredClone(provided as EntryDetails),
        },
        history: [
          { version: 1, recordedAt, details: structuredClone(details) },
        ],
      };
      state.entries.push(entry);
      state.requests[requestId] = { fingerprint, entryId: entry.id };
      return presentEntry(entry);
    };
    return { context, apply };
  }
  async update(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = editSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, details: provided, confirmReconciled } = parsed.data;
    await this.accountReferences(session, provided as EntryDetails);
    return this.repository.changeLedger(context, (state) => {
      const entry = state.entries.find((item) => item.id === id);
      if (!entry) throw new ApplicationFailure("notFound");
      if (entry.version !== version) throw new ApplicationFailure("conflict");
      // Nature is immutable: transfers are edited as one linked operation.
      if (entry.kind !== provided.kind) throw new ApplicationFailure("invalid");
      if (entry.reconciliationId && !confirmReconciled)
        throw new ApplicationFailure("conflict");
      const details = this.withSplitIds(provided as EntryDetails);
      this.references(state, details);
      // Cleared optional fields must not survive from the previous revision.
      Object.assign(
        entry,
        {
          splits: null,
          direction: null,
          destinationAmount: null,
          destinationCurrency: null,
        },
        details,
        { version: version + 1 },
      );
      // A manual edit wins over rules, and a reviewed record leaves its conciliation.
      entry.ruleExempt = true;
      if (entry.reconciliationId) entry.reconciliationId = null;
      entry.history.push({
        version: entry.version,
        recordedAt: this.runtime.now(),
        details: structuredClone(details),
      });
      return presentEntry(entry);
    });
  }
  /**
   * Removes a typing mistake. The row stays as a tombstone (nothing is physically erased), so
   * balances, faturas and analyses stop counting it at once. Conciliated records ask confirmation.
   */
  async remove(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = removeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(context, (state) => {
      const entry = state.entries.find((item) => item.id === id);
      if (!entry) throw new ApplicationFailure("notFound");
      if (entry.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      if (entry.reconciliationId && !parsed.data.confirmReconciled)
        throw new ApplicationFailure("conflict");
      state.entries = state.entries.filter((item) => item.id !== id);
      state.attachments = state.attachments.filter(
        (item) => item.entryId !== id,
      );
      return { id };
    });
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
      !state.labels.some(
        (label) => label.id === f.tagId && label.type === "tag",
      )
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
                  (part) => part.categoryId === f.categoryId,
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
        new Map(
          entries.map((entry) => [
            entry.id,
            {
              categoryId: entry.categoryId,
              name:
                state.labels.find((label) => label.id === entry.categoryId)
                  ?.name ?? null,
            },
          ]),
        ),
        new Map(
          entries
            .filter((entry) => entry.splits?.length)
            .map((entry) => [
              entry.id,
              entry.splits!.map((part) => ({
                categoryId: part.categoryId,
                name:
                  state.labels.find((label) => label.id === part.categoryId)
                    ?.name ?? null,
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
      transferBoundary: evidence.filter(
        (leg) =>
          leg.kind === "transfer" &&
          evidence.filter((other) => other.entryId === leg.entryId).length ===
            1,
      ).length,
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
    return this.repository.changeLedger(context, (state) => {
      const label = state.labels.find((item) => item.id === id);
      if (!label) throw new ApplicationFailure("notFound");
      if (label.version !== version) throw new ApplicationFailure("conflict");
      if (replacementId) {
        if (replacementId === id) throw new ApplicationFailure("invalid");
        const target = state.labels.find((item) => item.id === replacementId);
        if (!target || target.type !== label.type)
          throw new ApplicationFailure("notFound");
      }
      const now = this.runtime.now();
      let affected = 0;
      for (const entry of state.entries) {
        const uses =
          label.type === "tag"
            ? entry.tagIds.includes(id)
            : entry.categoryId === id ||
              (entry.splits ?? []).some((part) => part.categoryId === id);
        if (!uses) continue;
        affected += 1;
        if (label.type === "tag")
          entry.tagIds = [
            ...new Set(
              entry.tagIds.flatMap((tag) =>
                tag === id ? (replacementId ? [replacementId] : []) : [tag],
              ),
            ),
          ];
        else {
          if (entry.categoryId === id) entry.categoryId = replacementId;
          for (const part of entry.splits ?? [])
            if (part.categoryId === id) part.categoryId = replacementId;
        }
        this.revise(entry, now);
      }
      for (const child of state.labels)
        if (child.parentId === id) child.parentId = label.parentId;
      for (const rule of state.rules) {
        if (rule.setCategoryId === id) rule.setCategoryId = replacementId;
        rule.addTagIds = rule.addTagIds.filter((tag) => tag !== id);
      }
      state.labels = state.labels.filter((item) => item.id !== id);
      return { id, affected };
    });
  }
  private revise(entry: Entry, recordedAt: string) {
    entry.version += 1;
    entry.history.push({
      version: entry.version,
      recordedAt,
      details: structuredClone(detailsOf(entry)),
    });
  }

  // ---- batch editing ----
  private batchEffect(
    entry: Entry,
    change: z.infer<typeof batchPreviewSchema>["change"],
  ) {
    const categorizable =
      (entry.kind === "income" || entry.kind === "expense") &&
      !entry.cardPayment &&
      !entry.splits?.length;
    const categoryId =
      change.categoryId !== undefined && categorizable
        ? change.categoryId
        : entry.categoryId;
    const tagIds = [
      ...new Set([
        ...entry.tagIds.filter((id) => !change.removeTagIds?.includes(id)),
        ...(change.addTagIds ?? []),
      ]),
    ].slice(0, 20);
    return {
      categoryId,
      tagIds,
      payee: change.payee ?? entry.payee,
      status: change.status ?? entry.status,
    };
  }
  /** Shows previous and next values of every selected record before anything is written. */
  async batchPreview(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:read");
    const parsed = batchPreviewSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const state = await this.repository.readLedger(context);
    const items = parsed.data.ids.map((id) => {
      const entry = state.entries.find((item) => item.id === id);
      if (!entry) throw new ApplicationFailure("notFound");
      const next = this.batchEffect(entry, parsed.data.change);
      const changed =
        next.categoryId !== entry.categoryId ||
        next.payee !== entry.payee ||
        next.status !== entry.status ||
        next.tagIds.join() !== entry.tagIds.join();
      return {
        id,
        version: entry.version,
        description: entry.description,
        date: entry.date,
        amount: entry.amount,
        reconciled: !!entry.reconciliationId,
        before: {
          categoryId: entry.categoryId,
          tagIds: entry.tagIds,
          payee: entry.payee,
          status: entry.status,
        },
        after: next,
        changed: changed && !entry.reconciliationId,
      };
    });
    return {
      items,
      affected: items.filter((item) => item.changed).length,
      unchanged: items.filter((item) => !item.changed).length,
    };
  }
  /** All or nothing: one stale version or foreign id rejects the whole selection. */
  async batchApply(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = batchApplySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { items, change, requestId } = parsed.data;
    return this.repository.changeLedger(context, (state) => {
      const done = state.batches.find((item) => item.id === requestId);
      if (done) return { batchId: done.id, affected: done.items.length };
      for (const id of [
        ...(change.categoryId ? [change.categoryId] : []),
        ...(change.addTagIds ?? []),
      ])
        if (!state.labels.some((label) => label.id === id))
          throw new ApplicationFailure("notFound");
      const now = this.runtime.now();
      const batchItems = [];
      for (const { id, version } of items) {
        const entry = state.entries.find((item) => item.id === id);
        if (!entry) throw new ApplicationFailure("notFound");
        if (entry.version !== version) throw new ApplicationFailure("conflict");
        if (entry.reconciliationId) continue;
        const next = this.batchEffect(entry, change);
        const before = {
          categoryId: entry.categoryId,
          tagIds: [...entry.tagIds],
          payee: entry.payee,
          status: entry.status,
        };
        if (
          next.categoryId === before.categoryId &&
          next.payee === before.payee &&
          next.status === before.status &&
          next.tagIds.join() === before.tagIds.join()
        )
          continue;
        Object.assign(entry, next);
        entry.ruleExempt = true;
        this.revise(entry, now);
        batchItems.push({ entryId: id, before, versionAfter: entry.version });
      }
      state.batches.push({
        id: requestId,
        version: 0,
        recordedAt: now,
        items: batchItems,
        undoneAt: null,
      });
      return { batchId: requestId, affected: batchItems.length };
    });
  }
  /** Undo refuses to run over later edits: it never overwrites a newer correction. */
  async batchUndo(session: string | undefined, batchId: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      const batch = state.batches.find((item) => item.id === batchId);
      if (!batch) throw new ApplicationFailure("notFound");
      if (batch.undoneAt) throw new ApplicationFailure("conflict");
      const now = this.runtime.now();
      for (const item of batch.items) {
        const entry = state.entries.find((e) => e.id === item.entryId);
        if (!entry || entry.version !== item.versionAfter)
          throw new ApplicationFailure("conflict");
        Object.assign(entry, item.before);
        this.revise(entry, now);
      }
      batch.undoneAt = now;
      return { batchId, restored: batch.items.length };
    });
  }

  // ---- rules ----
  async rules(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return (await this.repository.readLedger(context)).rules.sort(
      (a, b) => a.priority - b.priority || a.name.localeCompare(b.name),
    );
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
    return this.repository.changeLedger(context, (state) => {
      for (const labelId of [
        ...(parsed.data.setCategoryId ? [parsed.data.setCategoryId] : []),
        ...parsed.data.addTagIds,
      ])
        if (!state.labels.some((label) => label.id === labelId))
          throw new ApplicationFailure("notFound");
      if (id) {
        const rule = state.rules.find((item) => item.id === id);
        if (!rule) throw new ApplicationFailure("notFound");
        if (rule.version !== version) throw new ApplicationFailure("conflict");
        Object.assign(rule, parsed.data);
        return rule;
      }
      if (state.rules.length >= 200) throw new ApplicationFailure("capacity");
      const rule: Rule = { ...parsed.data, id: this.runtime.id(), version: 0 };
      state.rules.push(rule);
      return rule;
    });
  }
  async removeRule(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      if (!state.rules.some((item) => item.id === id))
        throw new ApplicationFailure("notFound");
      state.rules = state.rules.filter((item) => item.id !== id);
      return { id };
    });
  }
  private ruleTargets(state: LedgerState, ruleId: string) {
    const rule = state.rules.find((item) => item.id === ruleId);
    if (!rule) throw new ApplicationFailure("notFound");
    // Only this rule decides here; records the user corrected by hand stay out.
    return {
      rule,
      targets: state.entries.filter(
        (entry) =>
          !entry.ruleExempt &&
          !entry.reconciliationId &&
          matchingRule([{ ...rule, active: true }], entry),
      ),
    };
  }
  async ruleImpact(session: string | undefined, ruleId: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.repository.readLedger(context);
    const { rule, targets } = this.ruleTargets(state, ruleId);
    return {
      items: targets
        .map((entry) => ({
          entry,
          next: applyRule(rule, entry),
        }))
        .filter(
          ({ entry, next }) =>
            next.categoryId !== entry.categoryId ||
            next.payee !== entry.payee ||
            next.tagIds.join() !== entry.tagIds.join(),
        )
        .map(({ entry, next }) => ({
          id: entry.id,
          date: entry.date,
          description: entry.description,
          before: { categoryId: entry.categoryId, payee: entry.payee },
          after: { categoryId: next.categoryId, payee: next.payee },
        })),
    };
  }
  async applyRuleToHistory(session: string | undefined, ruleId: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      const { rule, targets } = this.ruleTargets(state, ruleId);
      const now = this.runtime.now();
      let affected = 0;
      for (const entry of targets) {
        const next = applyRule(rule, entry);
        if (
          next.categoryId === entry.categoryId &&
          next.payee === entry.payee &&
          next.tagIds.join() === entry.tagIds.join()
        )
          continue;
        entry.categoryId = next.categoryId;
        entry.payee = next.payee;
        entry.tagIds = next.tagIds;
        entry.ruleId = rule.id;
        this.revise(entry, now);
        affected += 1;
      }
      return { affected };
    });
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
    const { min = null, max = null, ...filters } = parsed.data.filters;
    return this.repository.changeLedger(context, (state) => {
      if (state.views.length >= 50) throw new ApplicationFailure("capacity");
      if (
        state.views.some(
          (view) => view.name.toLowerCase() === parsed.data.name.toLowerCase(),
        )
      )
        throw new ApplicationFailure("conflict");
      const view: SavedView = {
        id: this.runtime.id(),
        version: 0,
        name: parsed.data.name,
        filters: filters as SavedView["filters"],
        min,
        max,
      };
      state.views.push(view);
      return view;
    });
  }
  async removeView(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      if (!state.views.some((item) => item.id === id))
        throw new ApplicationFailure("notFound");
      state.views = state.views.filter((item) => item.id !== id);
      return { id };
    });
  }

  // ---- own transfers ----
  async transferMatches(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    const { entries } = await this.repository.readLedger(context);
    return transferCandidates(entries);
  }
  /**
   * Associates an outflow and an inflow as one transfer. The inflow leaves the active list but is
   * kept inside the operation, so the association can be undone with every field intact.
   */
  async linkTransfer(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = transferLinkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { outflowId, inflowId, outflowVersion, inflowVersion } = parsed.data;
    return this.repository.changeLedger(context, (state) => {
      const out = state.entries.find((item) => item.id === outflowId);
      const inn = state.entries.find((item) => item.id === inflowId);
      if (!out || !inn) throw new ApplicationFailure("notFound");
      if (out.version !== outflowVersion || inn.version !== inflowVersion)
        throw new ApplicationFailure("conflict");
      if (
        out.kind !== "expense" ||
        inn.kind !== "income" ||
        out.accountId === inn.accountId ||
        out.cardPayment ||
        out.reconciliationId ||
        inn.reconciliationId
      )
        throw new ApplicationFailure("invalid");
      const sameCurrency = out.currency === inn.currency;
      if (sameCurrency && !new Money(out.amount).eq(inn.amount))
        throw new ApplicationFailure("invalid");
      const previous = structuredClone(detailsOf(out));
      const { tenantId, ...end } = inn;
      void tenantId;
      Object.assign(out, {
        kind: "transfer",
        destinationAccountId: inn.accountId,
        destinationDate: inn.date,
        destinationAmount: sameCurrency ? null : inn.amount,
        destinationCurrency: sameCurrency ? null : inn.currency,
        categoryId: null,
        splits: null,
        status: "posted",
        mergedFrom: previous,
        mergedEnd: structuredClone(end),
      });
      this.revise(out, this.runtime.now());
      state.entries = state.entries.filter((item) => item.id !== inflowId);
      return presentEntry(out);
    });
  }
  async unlinkTransfer(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      const entry = state.entries.find((item) => item.id === id);
      if (!entry) throw new ApplicationFailure("notFound");
      if (!entry.mergedFrom || !entry.mergedEnd)
        throw new ApplicationFailure("invalid");
      const { mergedFrom, mergedEnd } = entry;
      Object.assign(entry, mergedFrom, {
        destinationAmount: null,
        destinationCurrency: null,
        mergedFrom: null,
        mergedEnd: null,
      });
      this.revise(entry, this.runtime.now());
      // The second end returns under a new id: its previous row remains a tombstone.
      const restored: Entry = {
        ...structuredClone(mergedEnd),
        id: this.runtime.id(),
        tenantId: context.tenantId,
        version: 1,
      };
      state.entries.push(restored);
      return { outflow: presentEntry(entry), inflow: presentEntry(restored) };
    });
  }

  // ---- exchange rates ----
  async rates(session: string | undefined) {
    const context = await this.access.authorize(session, "ledger:read");
    return (await this.repository.readLedger(context)).rates.sort(
      (a, b) =>
        b.date.localeCompare(a.date) || a.currency.localeCompare(b.currency),
    );
  }
  async saveRate(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = rateSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    if (!new Money(parsed.data.rate).gt(0))
      throw new ApplicationFailure("invalid");
    return this.repository.changeLedger(context, (state) => {
      const previous = state.rates.find(
        (item) =>
          item.currency === parsed.data.currency &&
          item.date === parsed.data.date,
      );
      if (previous) return Object.assign(previous, parsed.data);
      if (state.rates.length >= 5000) throw new ApplicationFailure("capacity");
      const rate: FxRate = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
      };
      state.rates.push(rate);
      return rate;
    });
  }
  async removeRate(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.repository.changeLedger(context, (state) => {
      if (!state.rates.some((item) => item.id === id))
        throw new ApplicationFailure("notFound");
      state.rates = state.rates.filter((item) => item.id !== id);
      return { id };
    });
  }
}

/** The user-visible fields of an entry, without its bookkeeping. */
export function detailsOf(entry: Entry): EntryDetails {
  const {
    id,
    tenantId,
    version,
    origin,
    history,
    reconciliationId,
    ruleId,
    ruleExempt,
    mergedEnd,
    mergedFrom,
    ...details
  } = entry;
  void [id, tenantId, version, origin, history];
  void [reconciliationId, ruleId, ruleExempt, mergedEnd, mergedFrom];
  return details;
}
