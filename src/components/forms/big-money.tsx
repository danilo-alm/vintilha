"use client";

import { Input, type InputProps } from "@/components/ui/input";
import { MoneyInput, type MoneyInputProps } from "@/components/ui/money-input";
import { cn } from "@/lib/utils";

/**
 * The amount a form is about: large, over a line instead of inside a box. Violet when it is its
 * turn; the caret and the line say where one types. A long one gets smaller, so every digit stays
 * in view.
 */
const look = (value: string) => ({
  "data-step-focus": "",
  className:
    "items-center rounded-none border-0 border-b-[3px] border-input bg-transparent hover:border-primary has-[input:focus-visible]:border-primary has-[input:focus-visible]:ring-0 has-[input:focus-visible]:ring-offset-0 has-[input[aria-invalid=true]]:ring-0 pointer-fine:min-h-11 [&>span:first-child]:ps-0 [&>span:first-child>span]:text-xl [&>span:first-child>span]:font-normal",
  inputClassName: cn(
    "py-1 font-semibold tabular-nums",
    value.length > 13
      ? "text-xl"
      : value.length > 9
        ? "text-2xl"
        : "text-[2rem] leading-10",
  ),
});

export function BigMoney({ value = "", ...props }: MoneyInputProps) {
  return <MoneyInput {...props} value={value} {...look(value)} />;
}

/** The same for a number with its own decimal places, such as an exchange rate. */
export function BigDecimal({
  value = "",
  ...props
}: Omit<InputProps, "value" | "type"> & { value?: string }) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      {...look(value)}
    />
  );
}
