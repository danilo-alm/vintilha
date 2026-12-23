"use client";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { HelpPopover } from "@/components/ui/help-popover";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import {
  MutationError,
  useMutation,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";
import { Checkbox } from "@/components/ui/checkbox";
import { DateField, MonthField } from "@/components/ui/date-field";
import { Field as FormField, FieldLegend } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Input } from "@/components/ui/input";

export type Values = Record<string, string | boolean>;
export type Field = {
  name: string;
  label: string;
  hint?: string;
  optional?: boolean;
  /** Hide the field unless this returns true for the current values. */
  when?: (values: Values) => boolean;
  wide?: boolean;
} & (
  | {
      type: "text" | "date" | "month";
      max?: number;
    }
  | { type: "money" | "signed-money" }
  /** Exact decimal with its own scale, such as quantities (8 places) or unit prices (6). */
  | {
      type: "decimal";
      places: number;
      positive?: boolean;
      /** ISO code when the decimal is an amount of money, such as a unit price. */
      currency?: string;
    }
  | { type: "integer"; min?: number; max?: number }
  | { type: "select"; options: { value: string; label: string }[] }
  | { type: "multi"; options: { value: string; label: string }[] }
  | { type: "checkbox" }
  /** A value the form shows but does not let the person change here; never validated. */
  | { type: "static"; text: string }
);
const TemporalInput = ({
  mode,
  ...props
}: ComponentProps<typeof DateField> & { mode: "date" | "month" }) =>
  mode === "date" ? <DateField {...props} /> : <MonthField {...props} />;
const money = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
const signed = /^-?(0|[1-9]\d{0,11})(\.\d{1,2})?$/;
export const normalizeMoney = (value: string) =>
  value.trim().replace(/\s/g, "").replace(",", ".");

/**
 * Form driven by field definitions, used by planning and investment screens. Labels arrive
 * already translated. Validation here is convenience only: the server validates again.
 */
export function ResourceForm({
  id,
  fields,
  initial,
  endpoint,
  method,
  build,
  submitLabel,
  savingLabel,
  savedLabel,
  invalidLabel,
  reviewHref,
  redirectTo,
  resetOnSuccess = false,
  idempotent = false,
  preview,
  failureMessage,
}: {
  id: string;
  fields: Field[];
  initial: Values;
  endpoint: string;
  method: "POST" | "PATCH" | "PUT";
  /** Maps typed values to the request body. `requestId` is stable across retries. */
  build: (values: Values, requestId: string) => unknown;
  submitLabel: string;
  savingLabel: string;
  savedLabel: string;
  invalidLabel: string;
  reviewHref: string;
  redirectTo?: (result: unknown) => string;
  resetOnSuccess?: boolean;
  idempotent?: boolean;
  /** Live reading of the typed values, shown above the submit action. */
  preview?: (values: Values) => ReactNode;
  /** Replaces the generic failure text when the form knows what this failure means. */
  failureMessage?: (failure: MutationFailure, values: Values) => string | null;
}) {
  const router = useRouter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const ready = useHydrated();
  const [values, setValues] = useState<Values>(initial);
  const [bad, setBad] = useState<string[]>([]);
  const requestId = useRef(crypto.randomUUID());
  const set = (name: string, value: string | boolean) =>
    setValues((current) => ({ ...current, [name]: value }));
  const visible = fields.filter((field) => !field.when || field.when(values));
  const shownPreview = preview?.(values);
  return (
    <div className="@container">
      <form
        noValidate
        className="mt-2 grid gap-3.5 @md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const problems = visible.filter((field) => {
            const raw = values[field.name];
            if (field.type === "checkbox" || field.type === "static")
              return false;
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
            if (field.type === "money")
              return !money.test(normalizeMoney(text));
            if (field.type === "signed-money")
              return !signed.test(normalizeMoney(text));
            if (field.type === "decimal") {
              const normal = normalizeMoney(text);
              return (
                !new RegExp(
                  `^(0|[1-9]\\d{0,11})(\\.\\d{1,${field.places}})?$`,
                ).test(normal) ||
                (field.positive === true && !/[1-9]/.test(normal))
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
          });
          setBad(problems.map((field) => field.name));
          if (problems.length) {
            const inputId = `${id}-${problems[0]!.name}`;
            document.getElementById(inputId)?.focus();
            return;
          }
          const result = await send(
            endpoint,
            method,
            build(values, requestId.current),
          );
          if (!result) return;
          if (idempotent) requestId.current = crypto.randomUUID();
          if (resetOnSuccess) setValues(initial);
          if (dialog) dialog.complete(savedLabel);
          else notify(savedLabel);
          if (redirectTo && !dialog?.preserveRoute)
            router.push(redirectTo(result));
          router.refresh();
        }}
      >
        <fieldset disabled={!ready || pending} className="contents">
          {visible.map((field) => {
            const inputId = `${id}-${field.name}`;
            const invalid = bad.includes(field.name);
            const raw = values[field.name];
            return (
              <div
                key={field.name}
                className={`min-w-0 ${field.wide ? "@md:col-span-2" : ""}`}
              >
                {field.type === "static" ? (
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
                          <HelpPopover label={field.label}>
                            {field.hint}
                          </HelpPopover>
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
                    onChange={(e) => set(field.name, e.target.checked)}
                    label={field.label}
                  />
                ) : field.type === "multi" ? (
                  <fieldset>
                    <FieldLegend className="mb-0 flex items-center gap-1.5">
                      {field.label}
                      {field.hint && (
                        <HelpPopover label={field.label}>
                          {field.hint}
                        </HelpPopover>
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
                            onChange={(e) =>
                              set(
                                field.name,
                                (e.target.checked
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
                    label={field.label}
                    help={
                      field.hint && (
                        <HelpPopover label={field.label}>
                          {field.hint}
                        </HelpPopover>
                      )
                    }
                    error={invalid && invalidLabel}
                  >
                    {field.type === "select" ? (
                      <Select
                        value={String(raw ?? "")}
                        onValueChange={(value) => set(field.name, value)}
                        options={field.options}
                      />
                    ) : field.type === "date" || field.type === "month" ? (
                      <TemporalInput
                        mode={field.type}
                        value={String(raw ?? "")}
                        onChange={(e) => set(field.name, e.target.value)}
                      />
                    ) : field.type === "money" ||
                      field.type === "signed-money" ? (
                      <MoneyInput
                        currency="BRL"
                        allowNegative={field.type === "signed-money"}
                        value={String(raw ?? "")}
                        onValueChange={(value) => set(field.name, value)}
                      />
                    ) : (
                      <Input
                        currency={
                          field.type === "decimal" ? field.currency : undefined
                        }
                        inputMode={
                          field.type === "decimal" || field.type === "integer"
                            ? "decimal"
                            : undefined
                        }
                        maxLength={
                          field.type === "text" ? (field.max ?? 120) : undefined
                        }
                        value={String(raw ?? "")}
                        onChange={(e) => set(field.name, e.target.value)}
                      />
                    )}
                  </FormField>
                )}
              </div>
            );
          })}
          {shownPreview && <div className="@md:col-span-2">{shownPreview}</div>}
          <div
            className={`flex flex-wrap items-center gap-2 @md:col-span-2 ${dialog ? "justify-end border-t border-divider pt-4" : ""}`}
          >
            <FormDialogCancel />
            <Button type="submit" aria-busy={pending}>
              {pending ? savingLabel : submitLabel}
            </Button>
          </div>
        </fieldset>
        <div className="@md:col-span-2">
          <MutationError
            error={error}
            reviewHref={reviewHref}
            message={error ? failureMessage?.(error, values) : null}
          />
        </div>
      </form>
    </div>
  );
}
