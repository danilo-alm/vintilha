"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useHydrated } from "@/lib/use-hydrated";
import { Input } from "./input";
import { PasswordInput } from "./password-input";

/** For what is copied from another site: while it is empty, one tap pastes it. */
export function PasteInput({
  label,
  value,
  onValue,
  secret = false,
  invalid = false,
  required,
  disabled,
}: {
  /** Name of the field, said by the button as well. */
  label: string;
  value: string;
  onValue: (value: string) => void;
  secret?: boolean;
  invalid?: boolean;
  required?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations("Common");
  const field = useRef<HTMLInputElement>(null);
  const ready = useHydrated();
  const [blocked, setBlocked] = useState(false);
  // Out of a secure context, or refused by the person, the keyboard is what is left.
  const offered =
    ready && !blocked && !value && !!navigator.clipboard?.readText;
  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) onValue(text);
    } catch {
      setBlocked(true);
    }
    field.current?.focus();
  }
  const props = {
    ref: field,
    value,
    required,
    disabled,
    "aria-invalid": invalid || undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      onValue(event.target.value),
    autoComplete: "off",
    autoCapitalize: "none",
    autoCorrect: "off",
    spellCheck: false,
    // Password managers would offer the login of the Vintilha here.
    "data-1p-ignore": true,
    "data-lpignore": "true",
    trailing: offered ? (
      <button
        type="button"
        aria-label={t("pasteInto", { field: label })}
        disabled={disabled}
        onClick={() => void paste()}
        className="flex shrink-0 items-center rounded-control px-3.5 text-[15px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        {t("paste")}
      </button>
    ) : undefined,
  };
  return secret ? <PasswordInput {...props} /> : <Input {...props} />;
}
