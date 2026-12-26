"use client";
import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { Button } from "@/components/ui/button";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import {
  MutationError,
  useMutation,
  type MutationFailure,
} from "@/modules/transactions/components/mutation";
import { FieldControl } from "./field-control";
import {
  fieldIsInvalid,
  normalizeMoney,
  visibleFields,
  type Field,
  type Values,
} from "./fields";

export { normalizeMoney };
export type { Field, Values };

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
  const visible = visibleFields(fields, values);
  const shownPreview = preview?.(values);
  return (
    <div className="@container">
      <form
        noValidate
        className="mt-2 grid gap-3.5 @md:grid-cols-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const problems = visible.filter((field) =>
            fieldIsInvalid(field, values[field.name]),
          );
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
            return (
              <div
                key={field.name}
                className={`min-w-0 ${field.wide ? "@md:col-span-2" : ""}`}
              >
                <FieldControl
                  id={inputId}
                  field={field}
                  value={values[field.name]}
                  onChange={(value) => set(field.name, value)}
                  error={bad.includes(field.name) && invalidLabel}
                />
              </div>
            );
          })}
          {shownPreview && <div className="@md:col-span-2">{shownPreview}</div>}
          <div
            className={`action-row flex flex-wrap items-center gap-2 @md:col-span-2 ${dialog ? "justify-end border-t border-divider pt-4" : ""}`}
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
