"use client";

import { todayInBrazil } from "@/lib/brazil-date";
import {
  MovementForm,
  type RecordedEntry as EntryFormRecord,
} from "./movement-form";

export type { EntryFormRecord };

/** Adds a movement, on an account or on a card, or corrects one of an account. */
export function EntryForm({
  initialAccountId,
  accounts,
  ...props
}: Pick<
  Parameters<typeof MovementForm>[0],
  "accounts" | "labels" | "entry" | "returnQuery"
> & {
  initialAccountId?: string;
  /** Keeps contextual creation on its account while allowing other transfer destinations. */
  fixedAccountId?: string;
}) {
  return (
    <MovementForm
      {...props}
      accounts={accounts}
      initialPlaceId={accounts.find(({ id }) => id === initialAccountId)?.id}
      today={todayInBrazil()}
    />
  );
}
