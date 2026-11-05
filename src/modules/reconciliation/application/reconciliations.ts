import { z } from "zod";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type {
  BalanceRepository,
  StatementReader,
} from "@/modules/balances/application/balances";
import { balanceAt, type MovementLeg } from "@/modules/balances/domain/balance";
import {
  entryCapacity,
  type LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { day } from "@/modules/transactions/application/validation";
import {
  Money,
  legs,
  presentEntry,
  type Entry,
  type EntryDetails,
  type LedgerState,
  type Reconciliation,
} from "@/modules/transactions/domain/ledger";

const signed = z
  .string()
  .regex(/^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
  .transform((value) => new Money(value).toFixed(2));
const text = (max: number) =>
  z
    .string()
    .max(max)
    .trim()
    .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
const startSchema = z
  .object({
    requestId: z.string().uuid(),
    accountId: z.string().uuid(),
    from: day,
    to: day,
    statementBalance: signed,
    note: text(300).default(""),
  })
  .strict()
  .refine((v) => v.from <= v.to);
const versioned = z.object({ version: z.number().int().positive() }).strict();
const adjustSchema = z
  .object({
    version: z.number().int().positive(),
    justification: text(300),
  })
  .strict();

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
  async latestStatements(
    context: Parameters<StatementReader["latestStatements"]>[0],
  ) {
    const { reconciliations } = await this.ledger.readLedger(context);
    const latest = new Map<string, Reconciliation>();
    for (const item of reconciliations) {
      const known = latest.get(item.accountId);
      if (!known || item.to > known.to) latest.set(item.accountId, item);
    }
    return [...latest.values()].map((item) => ({
      accountId: item.accountId,
      amount: item.statementBalance,
      date: item.to,
    }));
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
    const movements: MovementLeg[] = state.entries.flatMap((entry) =>
      legs(entry).map((leg) => ({ ...leg, status: entry.status })),
    );
    const calculated = balanceAt(reference, movements, item.accountId, item.to);
    const inPeriod = state.entries
      .filter((entry) =>
        legs(entry).some(
          (leg) =>
            leg.accountId === item.accountId &&
            leg.date >= item.from &&
            leg.date <= item.to,
        ),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    const pending = inPeriod.filter((entry) => entry.status === "pending");
    const difference =
      calculated === null
        ? null
        : new Money(item.statementBalance).minus(calculated).toFixed(2);
    return {
      calculated,
      difference,
      movements: inPeriod.map(presentEntry),
      pendingCount: pending.length,
      // No reference means the account cannot be declared as conferred by inference.
      limitation: reference === null ? ("noReference" as const) : null,
      referenceDate: reference?.date ?? null,
      canClose:
        item.status === "open" &&
        difference !== null &&
        new Money(difference).isZero() &&
        pending.length === 0,
    };
  }
  async list(session: string | undefined, accountId?: string) {
    const context = await this.access.authorize(session, "ledger:read");
    const state = await this.ledger.readLedger(context);
    const items = state.reconciliations
      .filter((item) => !accountId || item.accountId === accountId)
      .sort((a, b) => b.to.localeCompare(a.to));
    return Promise.all(
      items.map(async (item) => {
        const { calculated, difference, pendingCount, limitation } =
          await this.situation(session, state, item);
        return { ...item, calculated, difference, pendingCount, limitation };
      }),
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
    const { requestId, ...details } = parsed.data;
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    if (!(await this.accounts.find(accountContext, details.accountId)))
      throw new ApplicationFailure("notFound");
    return this.ledger.changeLedger(context, (state) => {
      const done = state.reconciliations.find((r) => r.id === requestId);
      if (done) return done;
      if (
        state.reconciliations.some(
          (r) =>
            r.accountId === details.accountId &&
            r.status === "closed" &&
            r.from <= details.to &&
            r.to >= details.from,
        )
      )
        throw new ApplicationFailure("conflict");
      const item: Reconciliation = {
        ...details,
        id: requestId,
        version: 0,
        status: "open",
        createdAt: this.runtime.now(),
        closedAt: null,
        adjustmentEntryId: null,
        entryIds: [],
      };
      state.reconciliations.push(item);
      return item;
    });
  }
  /** What the adjustment would do. Nothing is written; the user reads this before confirming. */
  async adjustmentPreview(session: string | undefined, id: string) {
    const detail = await this.get(session, id);
    if (detail.difference === null) throw new ApplicationFailure("conflict");
    const value = new Money(detail.difference);
    return {
      difference: detail.difference,
      direction: value.gte(0) ? ("in" as const) : ("out" as const),
      amount: value.abs().toFixed(2),
      balanceBefore: detail.calculated,
      balanceAfter: detail.statementBalance,
      date: detail.to,
      pendingCount: detail.pendingCount,
    };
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
    return this.ledger.changeLedger(context, (state) => {
      const item = state.reconciliations.find((r) => r.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      if (item.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      if (item.status !== "open") throw new ApplicationFailure("conflict");
      if (state.entries.length >= entryCapacity)
        throw new ApplicationFailure("capacity");
      const recordedAt = this.runtime.now();
      const details: EntryDetails = {
        kind: "adjustment",
        amount: preview.amount,
        currency: account.currency,
        accountId: item.accountId,
        destinationAccountId: null,
        date: preview.date,
        destinationDate: null,
        description: parsed.data.justification,
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
        direction: preview.direction,
      };
      const entry: Entry = {
        ...details,
        id: this.runtime.id(),
        tenantId: context.tenantId,
        version: 1,
        origin: {
          type: "reconciliation",
          recordedAt,
          original: structuredClone(details),
          batchId: item.id,
        },
        history: [
          { version: 1, recordedAt, details: structuredClone(details) },
        ],
      };
      state.entries.push(entry);
      item.adjustmentEntryId = entry.id;
      return { reconciliation: item, entry: presentEntry(entry) };
    });
  }
  /** Only closes with zero difference and no pending movement; records become protected. */
  async close(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = versioned.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const detail = await this.get(session, id);
    if (!detail.canClose) throw new ApplicationFailure("conflict");
    return this.ledger.changeLedger(context, (state) => {
      const item = state.reconciliations.find((r) => r.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      if (item.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      // Rechecked under the tenant lock: a concurrent edit may have changed the picture.
      const current = new Set(detail.movements.map((entry) => entry.id));
      const inPeriod = state.entries.filter((entry) =>
        legs(entry).some(
          (leg) =>
            leg.accountId === item.accountId &&
            leg.date >= item.from &&
            leg.date <= item.to,
        ),
      );
      if (
        inPeriod.length !== current.size ||
        inPeriod.some((entry) => !current.has(entry.id))
      )
        throw new ApplicationFailure("conflict");
      for (const entry of inPeriod) entry.reconciliationId = item.id;
      item.status = "closed";
      item.closedAt = this.runtime.now();
      item.entryIds = inPeriod.map((entry) => entry.id);
      return item;
    });
  }
  async reopen(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "ledger:write");
    const parsed = versioned.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.ledger.changeLedger(context, (state) => {
      const item = state.reconciliations.find((r) => r.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      if (item.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      for (const entry of state.entries)
        if (entry.reconciliationId === id) entry.reconciliationId = null;
      item.status = "open";
      item.closedAt = null;
      item.entryIds = [];
      return item;
    });
  }
  async remove(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "ledger:write");
    return this.ledger.changeLedger(context, (state) => {
      const item = state.reconciliations.find((r) => r.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      if (item.status === "closed") throw new ApplicationFailure("conflict");
      state.reconciliations = state.reconciliations.filter((r) => r.id !== id);
      return { id };
    });
  }
}
