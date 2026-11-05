import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type {
  Ledger,
  LedgerRepository,
} from "@/modules/transactions/application/ledger";
import { amount, day } from "@/modules/transactions/application/validation";
import { Money } from "@/modules/transactions/domain/ledger";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import {
  computeShares,
  me,
  openAmount,
  obligationOpen,
  obligationPerson,
  personBalances,
  shareMethods,
  type SharedExpense,
  type PersonalObligation,
} from "../domain/sharing";

const name = z
  .string()
  .max(80)
  .trim()
  .min(1)
  .refine((v) => !/[\u0000-\u001f\u007f]/u.test(v));
const createSchema = z
  .object({
    requestId: z.string().uuid(),
    entryId: z.string().uuid().nullable(),
    description: z
      .string()
      .max(160)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
    date: day,
    total: amount,
    method: z.enum(shareMethods),
    paidBy: name,
    participants: z
      .array(
        z
          .object({
            person: name,
            value: z
              .string()
              .regex(/^\d{1,12}(\.\d{1,4})?$/)
              .nullable(),
          })
          .strict(),
      )
      .min(2)
      .max(30),
  })
  .strict();
const settleSchema = z
  .object({
    requestId: z.string().uuid(),
    person: name,
    amount,
    accountId: z.string().uuid(),
    date: day,
  })
  .strict();
const obligationSchema = z
  .object({
    requestId: z.string().uuid(),
    debtor: name,
    creditor: name,
    amount,
    date: day,
    description: z
      .string()
      .max(160)
      .trim()
      .min(1)
      .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value)),
  })
  .strict()
  .refine((item) => (item.debtor === me) !== (item.creditor === me));

export interface SharingState {
  expenses: SharedExpense[];
  obligations: PersonalObligation[];
}
export interface SharingRepository {
  read(context: AccessContext): Promise<SharingState>;
  change<T>(
    context: AccessContext,
    change: (state: SharingState) => T,
  ): Promise<T>;
  /** Both collections and the cash movement commit or roll back together under tenant locks. */
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: SharingState, ledger: LedgerState) => T,
  ): Promise<T>;
}
/** Splits recorded in the user's own space. Nobody else gets access to anything (RF-13, D-29). */
export class Sharing {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: SharingRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly ledger: Pick<Ledger, "prepareReimbursement">,
    private readonly id: () => string,
  ) {}
  async overview(session: string | undefined) {
    const context = await this.access.authorize(session, "sharing:read");
    const { expenses, obligations } = await this.repository.read(context);
    return {
      balances: personBalances(expenses, obligations),
      obligations: obligations
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((item) => ({ ...item, open: obligationOpen(item) })),
      expenses: expenses
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((item) => ({
          ...item,
          /** Paid out of pocket versus the owner's own economic part: not the same number. */
          disbursed: item.paidBy === me ? item.total : "0.00",
          myShare: item.shares[me] ?? "0.00",
          open: item.people
            .filter((person) => person !== me)
            .map((person) => ({
              person,
              amount: openAmount(item, person),
            }))
            .filter(({ amount: value }) => !new Money(value).isZero()),
        })),
    };
  }
  async create(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "sharing:write");
    const parsed = createSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, participants, ...details } = parsed.data;
    const shares = computeShares(details.total, details.method, participants);
    if (!shares) throw new ApplicationFailure("invalid");
    if (!Object.hasOwn(shares, details.paidBy))
      throw new ApplicationFailure("invalid");
    // Without the owner in the split there is nothing to record in this space.
    if (!Object.hasOwn(shares, me)) throw new ApplicationFailure("invalid");
    if (details.entryId) {
      const ledgerContext = await this.access.authorize(session, "ledger:read");
      const { entries } = await this.ledgerRepository.readLedger(ledgerContext);
      const entry = entries.find((item) => item.id === details.entryId);
      if (!entry) throw new ApplicationFailure("notFound");
      if (!new Money(entry.amount).eq(details.total))
        throw new ApplicationFailure("invalid");
    }
    return this.repository.change(context, (state) => {
      const done = state.expenses.find((item) => item.id === requestId);
      if (done) return done;
      if (state.obligations.some((item) => item.id === requestId))
        throw new ApplicationFailure("conflict");
      if (state.expenses.length >= 5000)
        throw new ApplicationFailure("capacity");
      const expense: SharedExpense = {
        ...details,
        id: requestId,
        version: 0,
        people: participants.map((item) => item.person),
        shares,
        settlements: [],
      };
      state.expenses.push(expense);
      return expense;
    });
  }
  async createObligation(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "sharing:write");
    const parsed = obligationSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { requestId, ...details } = parsed.data;
    return this.repository.change(context, (state) => {
      const done = state.obligations.find((item) => item.id === requestId);
      if (done) {
        if (
          Object.entries(details).some(
            ([key, value]) => done[key as keyof typeof details] !== value,
          )
        )
          throw new ApplicationFailure("conflict");
        return done;
      }
      if (state.expenses.some((item) => item.id === requestId))
        throw new ApplicationFailure("conflict");
      if (state.obligations.length >= 5000)
        throw new ApplicationFailure("capacity");
      const item: PersonalObligation = {
        ...details,
        id: requestId,
        version: 0,
        settlements: [],
      };
      state.obligations.push(item);
      return item;
    });
  }
  /** Writes a `reimbursement` movement: real cash, classified apart from income and expenses. */
  async settle(session: string | undefined, id: string, input: unknown) {
    const parsed = settleSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const body = parsed.data;
    const context = await this.access.authorize(session, "sharing:write");
    const state = await this.repository.read(
      await this.access.authorize(session, "sharing:read"),
    );
    const current =
      state.expenses.find((item) => item.id === id) ??
      state.obligations.find((item) => item.id === id);
    if (!current) throw new ApplicationFailure("notFound");
    const incoming =
      "creditor" in current ? current.creditor === me : current.paidBy === me;
    const movement = await this.ledger.prepareReimbursement(session, {
      requestId: body.requestId,
      details: {
        kind: "reimbursement",
        direction: incoming ? "in" : "out",
        amount: body.amount,
        currency: "BRL",
        accountId: body.accountId,
        destinationAccountId: null,
        date: body.date,
        destinationDate: null,
        description: current.description,
        payee: body.person,
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      },
    });
    return this.repository.changeWithLedger(
      context,
      movement.context,
      (state, ledger) => {
        const item =
          state.expenses.find((expense) => expense.id === id) ??
          state.obligations.find((obligation) => obligation.id === id);
        if (!item) throw new ApplicationFailure("notFound");
        // Request ids are shared with the ledger; never attach one cash movement to two records.
        const used = [...state.expenses, ...state.obligations]
          .flatMap((record) =>
            record.settlements.map((payment) => ({ record, payment })),
          )
          .find(({ payment }) => payment.id === body.requestId);
        if (used) {
          const linked = ledger.entries.find(
            (entry) => entry.id === used.payment.entryId,
          );
          if (
            used.record.id !== id ||
            used.payment.person !== body.person ||
            used.payment.amount !== body.amount ||
            used.payment.date !== body.date ||
            linked?.accountId !== body.accountId
          )
            throw new ApplicationFailure("conflict");
          return used.payment;
        }
        const open =
          "debtor" in item
            ? body.person === obligationPerson(item)
              ? obligationOpen(item)
              : "0.00"
            : openAmount(item, body.person);
        if (new Money(body.amount).gt(open))
          throw new ApplicationFailure("invalid");
        // The ledger rejects a reused key; a pre-existing unrelated entry must not settle this record.
        if (ledger.requests[body.requestId])
          throw new ApplicationFailure("conflict");
        const entry = movement.apply(ledger);
        const settlement = {
          id: body.requestId,
          person: body.person,
          amount: body.amount,
          date: body.date,
          entryId: entry.id,
        };
        item.settlements.push(settlement);
        return settlement;
      },
    );
  }
  async remove(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "sharing:write");
    return this.repository.change(context, (state) => {
      const item =
        state.expenses.find((expense) => expense.id === id) ??
        state.obligations.find((obligation) => obligation.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      // A settled value already moved money; removing the split would orphan that movement.
      if (item.settlements.length) throw new ApplicationFailure("conflict");
      state.expenses = state.expenses.filter((expense) => expense.id !== id);
      state.obligations = state.obligations.filter(
        (obligation) => obligation.id !== id,
      );
      return { id };
    });
  }
}
