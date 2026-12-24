"use client";

import type { ComponentProps, ReactNode } from "react";
import { useLocale } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { DateField, MonthField } from "@/components/ui/date-field";
import { Field as FormField, FieldLegend } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { moneyDecimalSeparator } from "@/lib/money-input";
import type { Field } from "./fields";

const TemporalInput = ({
  mode,
  ...props
}: ComponentProps<typeof DateField> & { mode: "date" | "month" }) =>
  mode === "date" ? <DateField {...props} /> : <MonthField {...props} />;

/** The symbol in the field is only seen; a currency that is not the real is also said. */
export const LabelIn = ({
  currency = "BRL",
  children,
}: {
  currency?: string;
  children: string;
}) => (
  <>
    {children}
    {currency !== "BRL" && <span className="sr-only"> ({currency})</span>}
  </>
);

/** One field of a definition with its caption, help and error, the same in every kind of form. */
export function FieldControl({
  id: inputId,
  field,
  value: raw,
  onChange,
  error,
  focus = false,
}: {
  id: string;
  field: Field;
  value: string | boolean | undefined;
  onChange: (value: string | boolean) => void;
  /** Falsy means no error. */
  error?: ReactNode;
  /** The step it belongs to starts here. */
  focus?: boolean;
}) {
  const locale = useLocale();
  const known = (field.type === "text" && field.suggestions) || [];
  const start = focus ? { "data-step-focus": "" } : {};
  return field.type === "static" ? (
    <div role="group" aria-labelledby={`${inputId}-label`}>
      <div className="mb-1.5 flex min-h-5 items-center gap-1.5">
        <span
          id={`${inputId}-label`}
          className="text-[13px] leading-5 font-medium"
        >
          {field.label}
        </span>
        {field.hint && (
          <span className="-my-3 flex items-center">
            <HelpPopover label={field.label}>{field.hint}</HelpPopover>
          </span>
        )}
      </div>
      <p
        id={inputId}
        className="flex min-h-11 items-center rounded-lg bg-subtle px-3 text-sm text-muted-foreground pointer-fine:min-h-9"
      >
        {field.text}
      </p>
    </div>
  ) : field.type === "checkbox" ? (
    <Checkbox
      id={inputId}
      checked={raw === true}
      onChange={(event) => onChange(event.target.checked)}
      label={field.label}
    />
  ) : field.type === "multi" ? (
    <fieldset>
      <FieldLegend className="mb-0 flex items-center gap-1.5">
        {field.label}
        {field.hint && (
          <HelpPopover label={field.label}>{field.hint}</HelpPopover>
        )}
      </FieldLegend>
      <div className="mt-1 max-h-44 overflow-auto">
        {field.options.map((option) => {
          const selected = String(raw ?? "")
            .split("|")
            .filter(Boolean);
          return (
            <Checkbox
              key={option.value}
              checked={selected.includes(option.value)}
              onChange={(event) =>
                onChange(
                  (event.target.checked
                    ? [...selected, option.value]
                    : selected.filter((v) => v !== option.value)
                  ).join("|"),
                )
              }
              label={option.label}
            />
          );
        })}
      </div>
    </fieldset>
  ) : (
    <FormField
      id={inputId}
      label={
        <LabelIn currency={"currency" in field ? field.currency : undefined}>
          {field.label}
        </LabelIn>
      }
      help={
        field.hint && (
          <HelpPopover label={field.label}>{field.hint}</HelpPopover>
        )
      }
      hint={
        field.note && (
          <span aria-live="polite" className="block">
            {field.note}
          </span>
        )
      }
      error={error}
    >
      {field.type === "select" && field.segmented ? (
        <SegmentedControl
          name={inputId}
          aria-label={field.label}
          fill
          value={String(raw ?? "")}
          onValueChange={onChange}
          options={field.options}
        />
      ) : field.type === "select" ? (
        <Select
          value={String(raw ?? "")}
          onValueChange={onChange}
          options={field.options}
        />
      ) : field.type === "date" || field.type === "month" ? (
        <TemporalInput
          mode={field.type}
          value={String(raw ?? "")}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : field.type === "money" || field.type === "signed-money" ? (
        <MoneyInput
          {...start}
          currency={field.currency ?? "BRL"}
          allowNegative={field.type === "signed-money"}
          value={String(raw ?? "")}
          onValueChange={onChange}
        />
      ) : (
        <Input
          {...start}
          autoComplete="off"
          currency={field.type === "decimal" ? field.currency : undefined}
          inputMode={
            field.type === "decimal" || field.type === "integer"
              ? "decimal"
              : undefined
          }
          maxLength={field.type === "text" ? (field.max ?? 120) : undefined}
          value={
            field.type === "decimal"
              ? String(raw ?? "").replace(".", moneyDecimalSeparator(locale))
              : String(raw ?? "")
          }
          list={known.length ? `${inputId}-known` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {known.length > 0 && (
        <datalist id={`${inputId}-known`}>
          {known.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      )}
    </FormField>
  );
}
