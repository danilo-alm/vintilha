"use client";

import { MoneyInput, type MoneyInputProps } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";

/** The amount a step is about. A long one gets smaller, so every digit stays in view. */
export function BigMoney({ value = "", ...props }: MoneyInputProps) {
  return (
    <MoneyInput
      {...props}
      value={value}
      data-step-focus=""
      inputClassName={cn(
        "py-2.5 font-semibold tabular-nums",
        value.length > 13
          ? "text-base"
          : value.length > 9
            ? "text-xl"
            : "text-2xl leading-9",
      )}
    />
  );
}
