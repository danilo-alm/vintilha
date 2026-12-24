import type { ReactNode } from "react";
import type { SelectOption } from "@/components/ui/select";

/** What a form asks, as data, and what each kind of field accepts before the server is asked. */
export type Values = Record<string, string | boolean>;
export type Field = {
  name: string;
  label: string;
  /** Longer explanation, behind the help button. */
  hint?: string;
  /** Short reading of what is being typed, in view below the field. */
  note?: ReactNode;
  optional?: boolean;
  /** Hide the field unless this returns true for the current values. */
  when?: (values: Values) => boolean;
  wide?: boolean;
} & (
  | { type: "date" | "month" }
  | {
      type: "text";
      max?: number;
      /** Answers given before, offered while typing. */
      suggestions?: readonly string[];
    }
  | {
      type: "money" | "signed-money";
      /** ISO code; reais when absent. */
      currency?: string;
    }
  /** Exact decimal with its own scale, such as quantities (8 places) or unit prices (6). */
  | {
      type: "decimal";
      places: number;
      positive?: boolean;
      /** ISO code when the decimal is an amount of money, such as a unit price. */
      currency?: string;
    }
  | { type: "integer"; min?: number; max?: number }
  | {
      type: "select";
      options: SelectOption[];
      /** Two or three short options, all in view, for a mode that changes the field below it. */
      segmented?: boolean;
    }
  | { type: "multi"; options: { value: string; label: string }[] }
  | { type: "checkbox" }
  /** A value the form shows but does not let the person change here; never validated. */
  | { type: "static"; text: string }
);

/** A digit other than zero: the exact text is never converted to a number. */
export const isPositiveText = (value: string) => /[1-9]/.test(value);
const money = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const signed = /^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
export const normalizeMoney = (value: string) =>
  value.trim().replace(/\s/g, "").replace(",", ".");

export const visibleFields = (fields: readonly Field[], values: Values) =>
  fields.filter((field) => !field.when || field.when(values));

/** Whether the typed value has the shape of its field. The contract of the server has the last word. */
export function fieldIsInvalid(
  field: Field,
  raw: string | boolean | undefined,
): boolean {
  if (field.type === "checkbox" || field.type === "static") return false;
  const text = typeof raw === "string" ? raw.trim() : "";
  if (
    field.type === "text" &&
    typeof raw === "string" &&
    raw.length > (field.max ?? 120)
  )
    return true;
  if (!text)
    // A select with an explicit empty option ("None") may legitimately stay empty.
    return field.type === "select"
      ? !field.options.some((option) => option.value === "")
      : !field.optional;
  if (field.type === "money") return !money.test(normalizeMoney(text));
  if (field.type === "signed-money") return !signed.test(normalizeMoney(text));
  if (field.type === "decimal") {
    const normal = normalizeMoney(text);
    return (
      !new RegExp(`^(0|[1-9]\\d{0,11})(\\.\\d{1,${field.places}})?$`).test(
        normal,
      ) ||
      (field.positive === true && !isPositiveText(normal))
    );
  }
  if (field.type === "integer")
    return (
      !/^\d{1,6}$/.test(text) ||
      (field.min !== undefined && Number(text) < field.min) ||
      (field.max !== undefined && Number(text) > field.max)
    );
  if (field.type === "date") return !/^\d{4}-\d{2}-\d{2}$/.test(text);
  if (field.type === "month") return !/^\d{4}-\d{2}$/.test(text);
  return false;
}
