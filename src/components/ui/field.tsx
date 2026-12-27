"use client";

import {
  createContext,
  useContext,
  useId,
  useMemo,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { fieldError, fieldHint, fieldLabel } from "./field-styles";

type FieldState = { id: string; describedBy?: string; invalid: boolean };

const FieldContext = createContext<FieldState | null>(null);

const joinIds = (...ids: (string | undefined | false)[]) =>
  ids.filter(Boolean).join(" ") || undefined;

/** Controls inside belong to no Field, even when what opened them does. */
export const NoField = ({ children }: { children: ReactNode }) => (
  <FieldContext value={null}>{children}</FieldContext>
);

/** What a control takes from the surrounding Field. Anything set on the control itself wins. */
export function useFieldControl(props: {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
}) {
  const field = useContext(FieldContext);
  const generated = useId();
  return {
    id: props.id ?? field?.id ?? generated,
    "aria-describedby": joinIds(props["aria-describedby"], field?.describedBy),
    "aria-invalid": props["aria-invalid"] ?? (field?.invalid || undefined),
  };
}

export function FieldError({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <p id={id} role="alert" className={cn(fieldError, className)}>
      {children}
    </p>
  );
}

/**
 * Caption, control, hint and error. The control inside takes `id`, `aria-describedby` and
 * `aria-invalid` from here, and an `error` replaces nothing: the hint stays readable beside it.
 * `help` sits next to the caption, for a HelpPopover.
 */
export function Field({
  id: idProp,
  label,
  help,
  hint,
  error,
  className,
  children,
}: {
  id?: string;
  label: ReactNode;
  help?: ReactNode;
  hint?: ReactNode;
  /** Falsy means no error. */
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const generated = useId();
  const id = idProp ?? generated;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const value = useMemo(
    () => ({
      id,
      describedBy: joinIds(errorId, hintId),
      invalid: !!error,
    }),
    [id, errorId, hintId, error],
  );
  return (
    <FieldContext value={value}>
      <div className={cn("min-w-0", className)}>
        <div className="mb-1.5 flex min-h-5 items-center gap-1.5">
          <label htmlFor={id} className={cn(fieldLabel, "min-w-0")}>
            {label}
          </label>
          {/* The help target is taller than the caption; it must not push this control out of line. */}
          {help && <span className="-my-3 flex items-center">{help}</span>}
        </div>
        {children}
        {hint && (
          <p id={hintId} className={fieldHint}>
            {hint}
          </p>
        )}
        {error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    </FieldContext>
  );
}

/** Caption for a group of choices, with the same rhythm as Field. */
export function FieldLegend({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <legend className={cn(fieldLabel, "mb-1.5", className)}>{children}</legend>
  );
}
