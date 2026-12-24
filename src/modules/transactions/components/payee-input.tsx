"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { SuggestionInput } from "@/components/ui/suggestion-input";
import type { InputProps } from "@/components/ui/input";
import { usePayeeSuggestions } from "@/lib/entity-selectors";
import { matchingPayees, type PayeeSuggestion } from "../read-models/payees";

/** Free text for whoever was paid or paid, suggesting the names already used. */
export function PayeeInput(
  props: Omit<
    Parameters<typeof KnownNameInput<PayeeSuggestion>>[0],
    "known" | "maxLength"
  >,
) {
  return (
    <KnownNameInput {...props} maxLength={120} known={usePayeeSuggestions()} />
  );
}

/** A text of the person's own, with the names that match it one tap away. */
export function KnownNameInput<T extends PayeeSuggestion>({
  known,
  value,
  onValueChange,
  onChoose,
  ...props
}: Pick<
  InputProps,
  "id" | "name" | "ref" | "onBlur" | "maxLength" | "enterKeyHint"
> & {
  known: readonly T[];
  value: string;
  onValueChange: (value: string) => void;
  /** Runs after the name is in the field. */
  onChoose?: (suggestion: T) => void;
}) {
  const t = useTranslations("Payees");
  const [open, setOpen] = useState(false);
  const options = useMemo(() => matchingPayees(known, value), [known, value]);
  return (
    <SuggestionInput
      {...props}
      value={value}
      onValueChange={onValueChange}
      options={options}
      // An emptied field stays quiet; the arrow keys still bring the most used names.
      open={open}
      onOpenChange={setOpen}
      optionKey={({ name }) => name}
      onChoose={(suggestion) => {
        onValueChange(suggestion.name);
        onChoose?.(suggestion);
      }}
      listLabel={t("suggestions")}
      renderOption={({ name }) => (
        <span className="truncate text-[13px]" title={name}>
          {name}
        </span>
      )}
    />
  );
}
