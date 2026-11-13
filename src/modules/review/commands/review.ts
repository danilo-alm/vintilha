import type { z } from "zod";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type {
  Dismissal,
  LedgerState,
} from "@/modules/transactions/domain/ledger";
import type { dismissSchema } from "../contracts/validation";

/** "Keep both" and similar: the hypothesis closes until the underlying data changes. */
export function dismissReviewItem(
  state: LedgerState,
  input: z.infer<typeof dismissSchema>,
  context: Pick<CommandContext, "now" | "newId">,
): Dismissal {
  const previous = state.dismissals.find((item) => item.key === input.key);
  if (previous) {
    previous.signature = input.signature;
    return previous;
  }
  const dismissal: Dismissal = {
    ...input,
    id: context.newId(),
    version: 0,
    recordedAt: context.now,
  };
  state.dismissals.push(dismissal);
  return dismissal;
}
