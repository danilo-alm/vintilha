"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { fieldAdornmentButton } from "./field-styles";
import { Input } from "./input";

const nativeValue = Object.getOwnPropertyDescriptor(
  globalThis.HTMLInputElement?.prototype ?? {},
  "value",
);

type SearchInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "leading" | "trailing" | "currency"
> & {
  /** Accessible name of the clear button, when the page has a more specific one. */
  clearLabel?: string;
};

/**
 * Search field with its own clear action. Works controlled and in GET forms: clearing dispatches a
 * real input event, so `onChange` runs as if the text had been deleted.
 */
export function SearchInput({
  clearLabel,
  ref,
  onChange,
  value,
  defaultValue,
  ...props
}: SearchInputProps) {
  const t = useTranslations("Shared");
  const input = useRef<HTMLInputElement | null>(null);
  const [typed, setTyped] = useState(String(defaultValue ?? ""));
  const current = value === undefined ? typed : String(value);
  useEffect(() => {
    const owner = input.current?.form;
    const reset = () => setTyped(String(defaultValue ?? ""));
    owner?.addEventListener("reset", reset);
    return () => owner?.removeEventListener("reset", reset);
  }, [defaultValue]);
  return (
    <Input
      {...props}
      ref={(element) => {
        input.current = element;
        if (typeof ref === "function") return ref(element);
        if (ref) ref.current = element;
      }}
      type="search"
      value={value}
      defaultValue={defaultValue}
      onChange={(event) => {
        setTyped(event.currentTarget.value);
        onChange?.(event);
      }}
      leading={<Search aria-hidden="true" />}
      trailing={
        current && !props.readOnly ? (
          <button
            type="button"
            className={fieldAdornmentButton}
            aria-label={clearLabel ?? t("clearSearch")}
            disabled={props.disabled}
            onClick={() => {
              const element = input.current;
              if (!element) return;
              nativeValue?.set?.call(element, "");
              element.dispatchEvent(new Event("input", { bubbles: true }));
              element.focus();
            }}
          >
            <X aria-hidden="true" />
          </button>
        ) : undefined
      }
    />
  );
}
