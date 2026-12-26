import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { Account } from "@/modules/accounts/domain/account";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { insertEntry } from "@/modules/transactions/commands/ledger";
import { movementOf } from "@/modules/transactions/commands/movement";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { isPositive } from "@/modules/transactions/read-models/amounts";
import type { operationDetailsSchema } from "../contracts/validation";
import { operationTotal } from "../domain/performance";
import type { InvestmentsState } from "../domain/state";
import { addOperation } from "./investments";

/**
 * A trade and the money of it, together: an own transfer between the account of the person and the
 * broker. It is neither spending nor income, and the net worth counts the position instead of the
 * balance of the broker, so nothing is counted twice.
 */
export function addPaidOperation(
  state: InvestmentsState,
  ledger: LedgerState,
  input: {
    id: string;
    details: z.infer<typeof operationDetailsSchema>;
    cashAccountId: string;
    cashDescription?: string;
    accounts: readonly Pick<Account, "id" | "currency">[];
    tenantId: string;
  },
  context: Pick<CommandContext, "now" | "newId">,
) {
  const { id, details, cashAccountId, accounts, tenantId } = input;
  const result = addOperation(state, details, context, id);
  const { operation } = result;
  const total = operationTotal(operation);
  // Costs took everything a sale paid: no money moved.
  if (!isPositive(total)) return result;
  const asset = state.assets.find((item) => item.id === operation.assetId);
  if (!asset) throw new ApplicationFailure("notFound");
  const buys = operation.type === "buy";
  const entry = insertEntry(
    ledger,
    {
      tenantId,
      requestId: id,
      details: movementOf(accounts, id, {
        kind: "transfer",
        amount: total,
        currency: "BRL",
        accountId: buys ? cashAccountId : operation.accountId,
        destinationAccountId: buys ? operation.accountId : cashAccountId,
        date: operation.date,
        destinationDate: operation.date,
        description:
          input.cashDescription ??
          `${buys ? "Compra" : "Venda"} de ${asset.ticker ?? asset.name}`,
        payee: "",
        notes: "",
        categoryId: null,
        tagIds: [],
        status: "posted",
      }),
      payment: null,
    },
    context,
  );
  operation.cashEntryId = entry.id;
  return result;
}
