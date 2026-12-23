"use client";

import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type Ref,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays } from "lucide-react";
import {
  formatTemporalValue,
  isAfterMax,
  isBeforeMin,
  maskTemporalInput,
  parseTemporalInput,
  temporalPattern,
  temporalPlaceholder,
  type TemporalMode,
} from "@/lib/calendar-date";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { DatePanel, MonthPanel } from "./calendar-panel";
import { FieldError, useFieldControl } from "./field";
import { fieldAdornmentButton, fieldGroup, fieldInner } from "./field-styles";
import { FloatingPanel } from "./floating-panel";
import { FieldInvalidIcon } from "./input";

/** The shape of a native change event that callers and `register` read: `target.value`, `target.name`. */
export type TemporalChangeEvent = {
  target: { name?: string; value: string };
  currentTarget: { name?: string; value: string };
  type: "change";
};

/**
 * What `ref` receives. `register` reads and writes `value` here and `setFocus` calls `focus`, so the
 * ISO value stays the only thing a form ever sees.
 */
export type TemporalFieldHandle = {
  name?: string;
  type: "text";
  value: string;
  focus: (options?: FocusOptions) => void;
  blur: () => void;
  select: () => void;
};

export type TemporalFieldProps = Omit<
  ComponentProps<"input">,
  | "type"
  | "value"
  | "defaultValue"
  | "onChange"
  | "ref"
  | "min"
  | "max"
  | "placeholder"
> & {
  /** `YYYY-MM-DD` or `YYYY-MM`, or empty. */
  value?: string | null;
  defaultValue?: string | null;
  min?: string | number;
  max?: string | number;
  onChange?: (event: TemporalChangeEvent) => unknown;
  ref?: Ref<TemporalFieldHandle>;
};

function TemporalField({
  mode,
  id,
  name,
  form,
  value: valueProp,
  defaultValue,
  min: minProp,
  max: maxProp,
  required,
  disabled,
  readOnly,
  onChange,
  onBlur,
  ref,
  className,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  ...props
}: TemporalFieldProps & { mode: TemporalMode }) {
  const t = useTranslations("Shared");
  const locale = useLocale();
  const ready = useHydrated();
  const min = minProp === undefined ? undefined : String(minProp);
  const max = maxProp === undefined ? undefined : String(maxProp);
  const pattern = useMemo(() => temporalPattern(locale, mode), [locale, mode]);
  const placeholder = temporalPlaceholder(pattern, {
    day: t("dateTokenDay"),
    month: t("dateTokenMonth"),
    year: t("dateTokenYear"),
  });
  const headingId = useId();
  const messageId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const caret = useRef<number | null>(null);
  /** The next change comes from typing over a complete value, so it is never a deletion. */
  const overwriting = useRef<{ caret: number | null } | null>(null);
  const [localValue, setLocalValue] = useState(defaultValue ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [open, setOpen] = useState(false);
  const value = valueProp === undefined ? localValue : (valueProp ?? "");
  const off = disabled || !ready;
  const initial = defaultValue ?? "";

  // A draft only counts while it agrees with the value; a value from outside replaces it.
  const draftCounts =
    draft !== null && (parseTemporalInput(draft, pattern) ?? "") === value;
  const text = draftCounts ? draft : formatTemporalValue(value, pattern);
  const malformed = left && !!text && !value;
  const early = isBeforeMin(value, min);
  const late = isAfterMax(value, max);
  const problem = malformed
    ? t(mode === "date" ? "dateInvalid" : "monthInvalid", {
        pattern: placeholder,
      })
    : early
      ? t(mode === "date" ? "dateBeforeMin" : "monthBeforeMin", {
          limit: formatTemporalValue(min!, pattern),
        })
      : late
        ? t(mode === "date" ? "dateAfterMax" : "monthAfterMax", {
            limit: formatTemporalValue(max!, pattern),
          })
        : null;
  const field = useFieldControl({
    id,
    "aria-describedby": problem
      ? [ariaDescribedBy, messageId].filter(Boolean).join(" ")
      : ariaDescribedBy,
    "aria-invalid": ariaInvalid,
  });
  const invalid = field["aria-invalid"] || !!problem || undefined;

  const latest = useRef(value);
  function commit(next: string) {
    if (valueProp === undefined) {
      setLocalValue(next);
      latest.current = next;
    }
    if (next !== value) {
      const target = { name, value: next };
      onChange?.({ target, currentTarget: target, type: "change" });
    }
  }
  useEffect(() => {
    latest.current = value;
  }, [value]);
  useImperativeHandle(
    ref,
    () => ({
      name,
      type: "text" as const,
      get value() {
        return latest.current;
      },
      set value(next: string) {
        // `register` writes here on mount and on reset, and reads right after. It also writes the
        // same value back when the form renders again, which must not erase what is being typed.
        if ((next ?? "") === latest.current) return;
        latest.current = next ?? "";
        setDraft(null);
        setLocalValue(next ?? "");
      },
      focus: (options) => input.current?.focus(options),
      blur: () => input.current?.blur(),
      select: () => input.current?.select(),
    }),
    [name],
  );
  // Native forms still block a malformed or out-of-range value on submit, as date inputs did.
  useEffect(() => {
    input.current?.setCustomValidity(
      (text && !value) || early || late
        ? (problem ??
            t(mode === "date" ? "dateInvalid" : "monthInvalid", {
              pattern: placeholder,
            }))
        : "",
    );
  }, [early, late, mode, placeholder, problem, t, text, value]);
  useEffect(() => {
    const owner = input.current?.form;
    const reset = () => {
      setDraft(null);
      setLeft(false);
      if (valueProp === undefined) setLocalValue(initial);
    };
    owner?.addEventListener("reset", reset);
    return () => owner?.removeEventListener("reset", reset);
  }, [initial, valueProp]);
  useLayoutEffect(() => {
    if (caret.current !== null && input.current) {
      input.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  /**
   * A complete value has no room for another digit: typing at its end starts over, and typing
   * inside it replaces the digit ahead, or the whole part when that digit could not start it.
   */
  function makeRoom(element: HTMLInputElement, digit: string) {
    const start = element.selectionStart;
    if (start === null || start !== element.selectionEnd) return;
    if (text.length < placeholder.length) return;
    const next = text.slice(start).search(/\d/);
    if (next < 0) {
      element.setSelectionRange(0, text.length);
      overwriting.current = { caret: null };
      return;
    }
    const at = start + next;
    const part = text.slice(0, at).split(pattern.separator).length - 1;
    const segment = pattern.order[part];
    const opensPart = at === 0 || text[at - 1] === pattern.separator;
    const fillsPart =
      opensPart &&
      segment !== "year" &&
      Number(digit) > (segment === "day" ? 3 : 1);
    element.setSelectionRange(at, at + (fillsPart ? 2 : 1));
    // "5" becomes "05/": the caret moves on to the next part.
    overwriting.current = { caret: fillsPart ? at + 3 : null };
  }

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus({ preventScroll: true });
  };
  const panelProps = {
    value,
    min,
    max,
    clearable: !required,
    headingId,
    onSelect: (next: string) => {
      setDraft(null);
      setLeft(false);
      commit(next);
      close(true);
    },
    onClear: () => {
      setDraft(null);
      setLeft(false);
      commit("");
      close(true);
    },
    onClose: () => close(true),
  };
  return (
    <div className={cn("min-w-0", className)}>
      {name && (
        <input
          type="hidden"
          name={name}
          form={form}
          value={value}
          disabled={disabled}
        />
      )}
      <div
        ref={setFrame}
        data-slot={`${mode}-field`}
        data-readonly={readOnly || undefined}
        className={cn("group/field", fieldGroup)}
      >
        <input
          {...props}
          {...field}
          aria-invalid={invalid}
          ref={input}
          type="text"
          form={form}
          inputMode="numeric"
          autoComplete="off"
          required={required}
          disabled={off}
          readOnly={readOnly}
          placeholder={placeholder}
          maxLength={mode === "date" ? 10 : 7}
          value={text}
          className={cn(fieldInner, "pe-1 tabular-nums")}
          onChange={(event) => {
            const element = event.currentTarget;
            const raw = element.value;
            setLeft(false);
            const pasted = parseTemporalInput(raw, pattern);
            const typedOver = overwriting.current;
            overwriting.current = null;
            const deleting = !typedOver && raw.length < text.length;
            const atEnd = element.selectionStart === raw.length;
            const masked = pasted
              ? formatTemporalValue(pasted, pattern)
              : maskTemporalInput(raw, pattern, { deleting });
            if (!atEnd) {
              // Mid-text edits keep the caret after the same number of digits.
              const digits = raw
                .slice(0, element.selectionStart ?? 0)
                .replace(/\D/g, "").length;
              let position = 0;
              for (let seen = 0; seen < digits && position < masked.length;)
                if (/\d/.test(masked[position++]!)) seen += 1;
              caret.current = typedOver?.caret ?? position;
            }
            setDraft(masked);
            commit(parseTemporalInput(masked, pattern) ?? "");
          }}
          onBlur={(event) => {
            const complete =
              text && !value
                ? parseTemporalInput(text, pattern, { allowShortYear: true })
                : null;
            if (complete) {
              setDraft(null);
              commit(complete);
            } else {
              setLeft(true);
              if (value) setDraft(null);
            }
            onBlur?.(event);
          }}
          onKeyDown={(event) => {
            props.onKeyDown?.(event);
            if (event.key === "ArrowDown" && !readOnly) {
              event.preventDefault();
              setOpen(true);
            }
            overwriting.current = null;
            if (
              /^\d$/.test(event.key) &&
              !readOnly &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.altKey
            )
              makeRoom(event.currentTarget, event.key);
          }}
        />
        <FieldInvalidIcon />
        {!readOnly && (
          <button
            ref={trigger}
            type="button"
            data-calendar-trigger
            className={fieldAdornmentButton}
            disabled={off}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={
              text && value
                ? t(mode === "date" ? "calendarChange" : "monthChange", {
                    value: text,
                  })
                : t(mode === "date" ? "calendarOpen" : "monthOpen")
            }
            onClick={() => setOpen((current) => !current)}
          >
            <CalendarDays aria-hidden="true" />
          </button>
        )}
      </div>
      {problem && <FieldError id={messageId}>{problem}</FieldError>}
      {open && frame && (
        <FloatingPanel
          anchor={frame}
          label={t(mode === "date" ? "calendarDialog" : "monthDialog")}
          onDismiss={() => close(false)}
          className={
            mode === "date"
              ? "w-80 pointer-fine:w-[17rem]"
              : "w-72 pointer-fine:w-64"
          }
        >
          {mode === "date" ? (
            <DatePanel {...panelProps} />
          ) : (
            <MonthPanel {...panelProps} />
          )}
        </FloatingPanel>
      )}
    </div>
  );
}

/**
 * Typed day with a mask in the locale's order, plus a calendar panel. The form value is exactly
 * `YYYY-MM-DD`, or empty while incomplete, like a native date input. Works with `value`,
 * `defaultValue` + `name` in GET forms, `register`, `Controller` and form reset.
 */
export function DateField(props: TemporalFieldProps) {
  return <TemporalField {...props} mode="date" />;
}

/** The same for a month. The form value is exactly `YYYY-MM`. */
export function MonthField(props: TemporalFieldProps) {
  return <TemporalField {...props} mode="month" />;
}
