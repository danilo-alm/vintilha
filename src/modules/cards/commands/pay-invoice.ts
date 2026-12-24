import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { insertEntry } from "@/modules/transactions/commands/ledger";
import {
  movementOf,
  type EntryAccount,
} from "@/modules/transactions/commands/movement";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import type { paymentSchema } from "../contracts/validation";
import type { CardsState } from "../domain/card";
import { cardInvoices, cardPayments } from "../read-models/cards";

/**
 * Records the outflow in the ledger as a card payment: cash, never consumption. An invoice that
 * has not started cannot be paid, and payments never exceed what it owes.
 */
export function payInvoice(
  ledger: LedgerState,
  input: {
    cards: CardsState;
    accounts: readonly EntryAccount[];
    cardId: string;
    body: z.infer<typeof paymentSchema>;
    tenantId: string;
  },
  context: CommandContext,
) {
  const { cards, cardId, body } = input;
  const { card, invoices } = cardInvoices(
    cards,
    cardPayments(ledger.entries, cardId),
    cardId,
    context.today,
  );
  const invoice = invoices.find((item) => item.cycle === body.cycle);
  if (!invoice) throw new ApplicationFailure("notFound");
  if (invoice.status === "future") throw new ApplicationFailure("invalid");
  const payment = { cardId, cycle: body.cycle };
  const details = movementOf(input.accounts, body.requestId, {
    kind: "expense",
    amount: body.amount,
    currency: "BRL",
    accountId: body.accountId,
    destinationAccountId: null,
    date: body.date,
    destinationDate: null,
    description: body.description ?? `Fatura ${card.nickname} ${body.cycle}`,
    payee: card.nickname,
    notes: "",
    categoryId: null,
    tagIds: [],
    status: "posted",
  });
  return insertEntry(
    ledger,
    {
      tenantId: input.tenantId,
      requestId: body.requestId,
      details: { ...details, cardPayment: payment },
      payment: { ...payment, invoiceTotal: invoice.total },
    },
    context,
  );
}
