"use client";

import type { ComponentProps, ReactNode } from "react";
import { useLocale } from "next-intl";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFieldControl } from "./field";
import { fieldGroup, fieldInner } from "./field-styles";

export type InputProps = ComponentProps<"input"> & {
  /** Decorative content before the text, such as an icon. */
  leading?: ReactNode;
  /** Content after the text, usually an icon button styled with `fieldAdornmentButton`. */
  trailing?: ReactNode;
  /** ISO code of the amount being typed: shows its symbol before the text. */
  currency?: string;
  /** Classes for the `<input>` itself; `className` goes to the frame. */
  inputClassName?: string;
};

function currencySymbol(locale: string, currency: string) {
  try {
    return (
      new Intl.NumberFormat(locale, { style: "currency", currency })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value ?? currency
    );
  } catch {
    return currency;
  }
}

/** Marks an invalid frame with more than color. Shown by CSS, so the tree never changes shape. */
export function FieldInvalidIcon() {
  return (
    <span
      aria-hidden="true"
      className="hidden shrink-0 items-center pe-2 text-danger group-has-[input[aria-invalid=true]]/field:flex"
    >
      <AlertCircle className="size-4" />
    </span>
  );
}

/**
 * Single-line field. Stays a native `<input>`, so `register`, `name`, `defaultValue`, `form=`,
 * `fieldset disabled` and form reset behave as usual, and `id`/`ref` reach the input itself.
 */
export function Input({
  id,
  className,
  inputClassName,
  leading,
  trailing,
  currency,
  readOnly,
  inputMode,
  ...props
}: InputProps) {
  const locale = useLocale();
  const field = useFieldControl({
    id,
    "aria-describedby": props["aria-describedby"],
    "aria-invalid": props["aria-invalid"],
  });
  const start =
    leading ??
    (currency ? (
      <span className="text-[13px] font-medium">
        {currencySymbol(locale, currency)}
      </span>
    ) : null);
  return (
    <div
      data-slot="input"
      data-readonly={readOnly || undefined}
      className={cn("group/field", fieldGroup, className)}
    >
      {start && (
        <span
          aria-hidden={currency && !leading ? true : undefined}
          className="pointer-events-none flex shrink-0 items-center ps-3 text-muted-foreground [&_svg]:size-4"
        >
          {start}
        </span>
      )}
      <input
        {...props}
        {...field}
        readOnly={readOnly}
        inputMode={inputMode}
        className={cn(
          fieldInner,
          start && "ps-2",
          trailing && "pe-1",
          (inputMode === "decimal" || inputMode === "numeric") &&
            "tabular-nums",
          inputClassName,
        )}
      />
      <FieldInvalidIcon />
      {trailing}
    </div>
  );
}
