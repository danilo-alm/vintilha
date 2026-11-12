import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type { ReferenceInput } from "../contracts/validation";
import type { BalancesState, StoredBalanceReference } from "../domain/balance";

/**
 * Records the balance reference of an account (D-28). The previous reference is kept in the
 * history; `version: null` means the account has none yet.
 */
export function setBalanceReference(
  draft: BalancesState,
  input: ReferenceInput & { accountId: string },
  context: Pick<CommandContext, "now">,
): StoredBalanceReference {
  const { accountId, version, ...details } = input;
  const subject = { collection: "balances.references", id: accountId } as const;
  const found = draft.references.find((item) => item.id === accountId);
  if (!found) {
    if (version !== null) throw new ApplicationFailure("conflict", subject);
    const item: StoredBalanceReference = {
      id: accountId,
      version: 0,
      ...details,
      recordedAt: context.now,
      history: [],
    };
    draft.references.push(item);
    return item;
  }
  if (found.version !== version)
    throw new ApplicationFailure("conflict", subject);
  found.history = [
    ...found.history,
    {
      version: found.version,
      recordedAt: found.recordedAt,
      date: found.date,
      amount: found.amount,
      note: found.note,
    },
  ];
  Object.assign(found, details, { recordedAt: context.now });
  return found;
}
