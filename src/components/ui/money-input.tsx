"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import {
  deleteMoneyDigit,
  formatMoneyInput,
  moneyCaretFromRight,
  moneyDecimalSeparator,
  moneyFromDigits,
  normalizeMoneyValue,
  parseMoneyPaste,
} from "@/lib/money-input";
import { Input, type InputProps } from "./input";

export type MoneyInputProps = Omit<
  InputProps,
  | "value"
  | "defaultValue"
  | "onChange"
  | "type"
  | "inputMode"
  | "placeholder"
  | "currency"
> & {
  /** Shown inside the field. Leave undefined only where the amount covers several currencies. */
  currency: string | undefined;
  /** Decimal units (3.99), or empty. Existing comma decimals are also accepted. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  allowNegative?: boolean;
};

/** The same accessible field frame as Input, with cents entered from right to left. */
export function MoneyInput({
  value: controlled,
  defaultValue = "",
  onValueChange,
  allowNegative = false,
  name,
  form,
  disabled,
  readOnly,
  ref,
  onKeyDown,
  onPaste,
  ...props
}: MoneyInputProps) {
  const locale = useLocale();
  const [local, setLocal] = useState(defaultValue);
  const value = controlled ?? local;
  const text = formatMoneyInput(value, locale);
  const input = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  // This also rerenders when normalization leaves the numeric value unchanged (for example zero).
  const [, refresh] = useState(0);
  function commit(next: string, raw?: string, position?: number) {
    if (raw !== undefined && position !== undefined) {
      const digitsRight = raw.slice(position).replace(/\D/g, "").length;
      caret.current = moneyCaretFromRight(
        formatMoneyInput(next, locale),
        digitsRight,
      );
    }
    if (controlled === undefined) setLocal(next);
    onValueChange?.(next);
    refresh((revision) => revision + 1);
  }
  useLayoutEffect(() => {
    if (caret.current !== null && input.current) {
      input.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });
  useEffect(() => {
    const owner = input.current?.form;
    const reset = () => {
      if (controlled === undefined) setLocal(defaultValue);
    };
    owner?.addEventListener("reset", reset);
    return () => owner?.removeEventListener("reset", reset);
  }, [controlled, defaultValue]);
  return (
    <>
      {name && (
        <input
          type="hidden"
          name={name}
          form={form}
          value={normalizeMoneyValue(value)}
          disabled={disabled}
        />
      )}
      <Input
        {...props}
        ref={(element) => {
          input.current = element;
          if (typeof ref === "function") return ref(element);
          if (ref) ref.current = element;
        }}
        form={form}
        type="text"
        inputMode="numeric"
        disabled={disabled}
        readOnly={readOnly}
        placeholder={`0${moneyDecimalSeparator(locale)}00`}
        value={text}
        onChange={(event) => {
          const element = event.currentTarget;
          const raw = element.value;
          const native = event.nativeEvent as InputEvent;
          const next = moneyFromDigits(raw, allowNegative);
          if (
            native.inputType?.startsWith("delete") &&
            next === normalizeMoneyValue(value) &&
            raw !== text
          ) {
            const position = element.selectionStart ?? raw.length;
            const deletion = deleteMoneyDigit(
              raw,
              position,
              position,
              native.inputType === "deleteContentBackward",
            );
            commit(
              moneyFromDigits(deletion.raw, allowNegative),
              deletion.raw,
              deletion.position,
            );
          } else {
            commit(next, raw, element.selectionStart ?? raw.length);
          }
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (
            event.defaultPrevented ||
            readOnly ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
          )
            return;
          const element = event.currentTarget;
          if (event.key === "Backspace" || event.key === "Delete") {
            event.preventDefault();
            const deletion = deleteMoneyDigit(
              text,
              element.selectionStart ?? text.length,
              element.selectionEnd ?? text.length,
              event.key === "Backspace",
            );
            commit(
              moneyFromDigits(deletion.raw, allowNegative),
              deletion.raw,
              deletion.position,
            );
          } else if (event.key === "," || event.key === ".") {
            event.preventDefault();
          } else if (event.key === "-" && allowNegative) {
            event.preventDefault();
            const replacesAll =
              element.selectionStart === 0 &&
              element.selectionEnd === text.length;
            const next = replacesAll
              ? "-"
              : value.startsWith("-")
                ? value.slice(1)
                : `-${value}`;
            const formatted = formatMoneyInput(next, locale);
            commit(next, formatted, formatted.length);
          }
        }}
        onPaste={(event) => {
          onPaste?.(event);
          if (event.defaultPrevented || readOnly) return;
          event.preventDefault();
          const pasted = event.clipboardData.getData("text");
          const next = parseMoneyPaste(pasted, locale, allowNegative);
          if (next === null) return;
          const element = event.currentTarget;
          const start = element.selectionStart ?? text.length;
          const end = element.selectionEnd ?? text.length;
          if (
            (start === 0 && end === text.length) ||
            !text ||
            /[.,]/.test(pasted)
          ) {
            commit(
              next,
              formatMoneyInput(next, locale),
              formatMoneyInput(next, locale).length,
            );
          } else {
            const raw =
              text.slice(0, start) +
              pasted.replace(/\D/g, "") +
              text.slice(end);
            commit(
              moneyFromDigits(raw, allowNegative),
              raw,
              start + pasted.replace(/\D/g, "").length,
            );
          }
        }}
      />
    </>
  );
}
