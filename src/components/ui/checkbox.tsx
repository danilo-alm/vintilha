import type { ComponentProps, ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { choiceIndicator } from "./field-styles";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  /** Without a label, only the box renders, for a caller that wraps it in its own `<label>`. */
  label?: ReactNode;
  description?: ReactNode;
  /** Classes for the `<label>` around box and text. */
  className?: string;
};

/**
 * The checkbox of the MultiSelect as a form control. Stays a native `<input>`, so it works in Server
 * Components, GET forms, `register` and form reset, and it shows the system colors in forced-colors.
 */
export function Checkbox({
  label,
  description,
  className,
  ...props
}: CheckboxProps) {
  const box = (
    <span className="checkbox-box relative inline-flex size-4 shrink-0">
      <input
        {...props}
        type="checkbox"
        className={cn(choiceIndicator, "size-4 rounded")}
      />
      <Check
        aria-hidden="true"
        strokeWidth={3}
        className="pointer-events-none absolute inset-0 choice-check m-auto size-3 text-primary-foreground peer-checked:peer-disabled:opacity-50 forced-colors:text-[CanvasText]"
      />
    </span>
  );
  if (label === undefined) return box;
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer gap-2.5 text-[13px] leading-5 has-disabled:cursor-not-allowed has-disabled:text-muted-foreground pointer-fine:min-h-8",
        description ? "items-start py-1.5" : "items-center",
        className,
      )}
    >
      <span className={cn("flex", description && "mt-0.5")}>{box}</span>
      {description ? (
        <span className="min-w-0">
          <span className="block font-medium">{label}</span>
          <span className="block text-xs leading-4 text-muted-foreground">
            {description}
          </span>
        </span>
      ) : (
        <span className="min-w-0 break-words">{label}</span>
      )}
    </label>
  );
}
