import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { insertEntry } from "@/modules/transactions/commands/ledger";
import {
  movementOf,
  type EntryAccount,
} from "@/modules/transactions/commands/movement";
import {
  payOccurrenceNeeds,
  type LedgerNeeds,
} from "@/modules/transactions/commands/needs";
import { Money, type LedgerState } from "@/modules/transactions/domain/ledger";
import type { payOccurrenceSchema } from "../contracts/validation";
import { seriesDates } from "../domain/recurrence";
import type { PlanningState } from "../domain/state";

interface Occurrence {
  id: string;
  body: z.infer<typeof payOccurrenceSchema>;
}
const linkOf = (state: PlanningState, { id, body }: Occurrence) =>
  state.recurrences
    .find((item) => item.id === id)
    ?.links.find((link) => link.date === body.date);

/** What `payOccurrence` reads in the ledger: the entry already linked to this date, if any. */
export const occurrenceLedgerNeeds = (
  state: PlanningState,
  input: Occurrence,
): LedgerNeeds =>
  payOccurrenceNeeds({
    requestId: input.body.requestId,
    linkedId: linkOf(state, input)?.entryId,
  });

/**
 * Creates the movement of an expected occurrence and links it, together. An occurrence already
 * realized is a conflict, except for the same request again, which answers the same entry. A
 * removed movement no longer realizes its occurrence, which can be paid again.
 */
export function payOccurrence(
  state: PlanningState,
  ledger: LedgerState,
  input: Occurrence & {
    accounts: readonly EntryAccount[];
    tenantId: string;
  },
  context: Pick<CommandContext, "now" | "newId">,
) {
  const { id, body } = input;
  const recurrence = state.recurrences.find((item) => item.id === id);
  if (!recurrence) throw new ApplicationFailure("notFound");
  if (seriesDates(recurrence, body.date, body.date).length !== 1)
    throw new ApplicationFailure("invalid");
  const linked = linkOf(state, input);
  const previous = ledger.requests[body.requestId];
  if (
    previous
      ? previous.entryId !== linked?.entryId
      : linked && ledger.entries.some((entry) => entry.id === linked.entryId)
  )
    throw new ApplicationFailure("conflict");
  const exception = recurrence.exceptions.find((e) => e.date === body.date);
  const amount =
    body.amount ??
    (exception?.action === "override" ? exception.amount : recurrence.amount);
  const accountId = body.accountId ?? recurrence.accountId;
  const account = input.accounts.find((item) => item.id === accountId);
  if (!account) throw new ApplicationFailure("notFound");
  const entry = insertEntry(
    ledger,
    {
      tenantId: input.tenantId,
      requestId: body.requestId,
      details: movementOf(input.accounts, body.requestId, {
        kind: recurrence.kind,
        amount: new Money(amount).toFixed(2),
        currency: account.currency,
        accountId,
        destinationAccountId: null,
        date: body.paidOn ?? body.date,
        destinationDate: null,
        description: recurrence.name,
        payee: "",
        notes: "",
        categoryId: recurrence.categoryId,
        tagIds: [],
        status: "posted",
      }),
      payment: null,
    },
    context,
  );
  recurrence.links = [
    ...recurrence.links.filter((link) => link.date !== body.date),
    { date: body.date, entryId: entry.id },
  ];
  return entry;
}
