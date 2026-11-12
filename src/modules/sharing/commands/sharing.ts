import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { insertEntry } from "@/modules/transactions/commands/ledger";
import {
  Money,
  type EntryDetails,
  type LedgerState,
} from "@/modules/transactions/domain/ledger";
import type {
  createSchema,
  obligationSchema,
  settleSchema,
} from "../contracts/validation";
import {
  computeShares,
  me,
  obligationOpen,
  obligationPerson,
  openAmount,
  type PersonalObligation,
  type SharedExpense,
} from "../domain/sharing";

export interface SharingState {
  expenses: SharedExpense[];
  obligations: PersonalObligation[];
}
type Settle = z.infer<typeof settleSchema>;

/**
 * Records a split once per request. The payer and the owner of the space must take part:
 * without the owner there is nothing to record here.
 */
export function splitShares(input: z.infer<typeof createSchema>) {
  const shares = computeShares(input.total, input.method, input.participants);
  if (!shares) throw new ApplicationFailure("invalid");
  if (!Object.hasOwn(shares, input.paidBy))
    throw new ApplicationFailure("invalid");
  if (!Object.hasOwn(shares, me)) throw new ApplicationFailure("invalid");
  return shares;
}

export function createSplit(
  state: SharingState,
  input: z.infer<typeof createSchema>,
) {
  const shares = splitShares(input);
  const { requestId, participants, ...details } = input;
  const done = state.expenses.find((item) => item.id === requestId);
  if (done) return done;
  if (state.obligations.some((item) => item.id === requestId))
    throw new ApplicationFailure("conflict");
  if (state.expenses.length >= 5000) throw new ApplicationFailure("capacity");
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
}

/** A direct debt between the owner and someone else, once per request. */
export function createObligation(
  state: SharingState,
  input: z.infer<typeof obligationSchema>,
) {
  const { requestId, ...details } = input;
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
}

/** The cash movement of a settlement: a `reimbursement`, apart from income and expenses. */
export function reimbursementDetails(
  current: SharedExpense | PersonalObligation,
  body: Settle,
): EntryDetails {
  const incoming =
    "creditor" in current ? current.creditor === me : current.paidBy === me;
  return {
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
  };
}

/**
 * Settles what someone owes or is owed, with the cash movement in the same unit of work. Never
 * more than is open; a repeated request returns the same settlement, and a request id is never
 * attached to two records.
 */
export function settle(
  state: SharingState,
  ledger: LedgerState,
  input: {
    id: string;
    body: Settle;
    tenantId: string;
    /** The cash movement, validated by the ledger's schema (see `reimbursementDetails`). */
    details: EntryDetails;
  },
  context: Pick<CommandContext, "now" | "newId">,
) {
  const { id, body } = input;
  const item =
    state.expenses.find((expense) => expense.id === id) ??
    state.obligations.find((obligation) => obligation.id === id);
  if (!item) throw new ApplicationFailure("notFound");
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
  if (new Money(body.amount).gt(open)) throw new ApplicationFailure("invalid");
  // The ledger rejects a reused key; a pre-existing unrelated entry must not settle this record.
  if (ledger.requests[body.requestId]) throw new ApplicationFailure("conflict");
  const entry = insertEntry(
    ledger,
    {
      tenantId: input.tenantId,
      requestId: body.requestId,
      details: input.details,
      payment: null,
    },
    context,
  );
  const settlement = {
    id: body.requestId,
    person: body.person,
    amount: body.amount,
    date: body.date,
    entryId: entry.id,
  };
  item.settlements.push(settlement);
  return settlement;
}

/** A settled value already moved money; removing the split would orphan that movement. */
export function removeShared(state: SharingState, input: { id: string }) {
  const item =
    state.expenses.find((expense) => expense.id === input.id) ??
    state.obligations.find((obligation) => obligation.id === input.id);
  if (!item) throw new ApplicationFailure("notFound");
  if (item.settlements.length) throw new ApplicationFailure("conflict");
  state.expenses = state.expenses.filter((expense) => expense.id !== input.id);
  state.obligations = state.obligations.filter(
    (obligation) => obligation.id !== input.id,
  );
  return { id: input.id };
}
