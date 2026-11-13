import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type {
  Attachment,
  LedgerState,
} from "@/modules/transactions/domain/ledger";

/** Records an attachment whose sealed object is already stored; the movement must exist. */
export function addAttachment(
  state: LedgerState,
  input: Omit<Attachment, "version" | "recordedAt">,
  context: Pick<CommandContext, "now">,
): Attachment {
  if (!state.entries.some((entry) => entry.id === input.entryId))
    throw new ApplicationFailure("notFound");
  const attachment: Attachment = {
    ...input,
    version: 0,
    recordedAt: context.now,
  };
  state.attachments.push(attachment);
  return attachment;
}

export function removeAttachment(state: LedgerState, input: { id: string }) {
  const attachment = state.attachments.find((item) => item.id === input.id);
  if (!attachment) throw new ApplicationFailure("notFound");
  state.attachments = state.attachments.filter((item) => item.id !== input.id);
  return attachment;
}
