"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import {
  editMoneyText,
  formatMoneyInput,
  moneyDecimalSeparator,
  moneyFromText,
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

/**
 * The same accessible field frame as Input. A whole number is whole units and the separator opens
 * the cents, as in every other number of the product; leaving the field completes them.
 */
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
  onBlur,
  onPaste,
  ...props
}: MoneyInputProps) {
  const locale = useLocale();
  const [local, setLocal] = useState(defaultValue);
  const value = controlled ?? local;
  /** What is being typed, before its cents are complete. */
  const [draft, setDraft] = useState<string | null>(null);
  const text =
    draft !== null &&
    moneyFromText(draft, locale) === normalizeMoneyValue(value)
      ? draft
      : formatMoneyInput(value, locale);
  const input = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  // This also rerenders when an edit leaves the text unchanged (a third decimal place).
  const [, refresh] = useState(0);
  function commit(next: { text: string; caret: number }) {
    caret.current = next.caret;
    setDraft(next.text);
    const amount = moneyFromText(next.text, locale);
    if (controlled === undefined) setLocal(amount);
    onValueChange?.(amount);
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
      setDraft(null);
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
        inputMode="decimal"
        disabled={disabled}
        readOnly={readOnly}
        placeholder={`0${moneyDecimalSeparator(locale)}00`}
        value={text}
        onChange={(event) => {
          const element = event.currentTarget;
          const raw = element.value;
          const native = event.nativeEvent as InputEvent;
          // Filled at once, by a suggestion of the keyboard, dictation or a script: read it like a
          // paste. A composition is still being typed.
          const atOnce =
            !native.inputType ||
            (/^insert(Replacement)?Text$/.test(native.inputType) &&
              raw.length > 1 &&
              native.data === raw);
          const whole = atOnce
            ? parseMoneyPaste(raw, locale, allowNegative)
            : null;
          const filled =
            whole === null ? null : formatMoneyInput(whole, locale);
          commit(
            filled === null
              ? editMoneyText(
                  text,
                  {
                    raw,
                    caret: element.selectionStart ?? raw.length,
                    data: native.data,
                    inputType: native.inputType,
                  },
                  locale,
                  allowNegative,
                )
              : { text: filled, caret: filled.length },
          );
        }}
        onBlur={(event) => {
          setDraft(null);
          onBlur?.(event);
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
          const whole = formatMoneyInput(next, locale);
          commit(
            (start === 0 && end === text.length) || /[.,]/.test(pasted)
              ? { text: whole, caret: whole.length }
              : editMoneyText(
                  text,
                  {
                    raw: text.slice(0, start) + pasted + text.slice(end),
                    caret: start + pasted.length,
                  },
                  locale,
                  allowNegative,
                ),
          );
        }}
      />
    </>
  );
}
