import type { ChangeEventHandler, ComponentProps, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { SelectionSlide } from "./selection-slide";

export type SegmentedOption<Value extends string = string> = {
  value: Value;
  label: ReactNode;
  disabled?: boolean;
};

/**
 * Few short mutually exclusive options, built on native radios: arrow keys, `name`, `register` and
 * form reset come for free. Same height as a field. Controlled with `value`, or uncontrolled with
 * `defaultValue` or `register` (whose `ref` reaches every radio, as it expects).
 *
 * Give it a name with `aria-label`/`aria-labelledby`, or put it inside a `<fieldset>` with a legend.
 */
export function SegmentedControl<Value extends string = string>({
  name,
  options,
  value,
  defaultValue,
  onValueChange,
  onChange,
  onBlur,
  ref,
  fill,
  disabled,
  form,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: {
  name: string;
  options: readonly SegmentedOption<Value>[];
  value?: Value;
  defaultValue?: Value;
  onValueChange?: (value: Value) => void;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  onBlur?: ComponentProps<"input">["onBlur"];
  ref?: Ref<HTMLInputElement>;
  /** Share the whole width instead of hugging the labels. */
  fill?: boolean;
  disabled?: boolean;
  form?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={cn(
        "relative isolate max-w-full flex-wrap gap-0.5 rounded-control bg-subtle p-[3px]",
        fill ? "grid auto-cols-fr grid-flow-col" : "flex w-fit",
        className,
      )}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-10 cursor-pointer items-center justify-center rounded-control px-3.5 text-center text-sm leading-4 font-semibold text-muted-foreground transition-colors hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:ring-1 has-checked:ring-outline has-checked:ring-inset has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring pointer-fine:min-h-8.5 forced-colors:has-checked:outline-2 forced-colors:has-checked:outline-[Highlight]"
        >
          <input
            ref={ref}
            type="radio"
            name={name}
            form={form}
            value={option.value}
            disabled={disabled || option.disabled}
            className="sr-only"
            {...(value === undefined
              ? defaultValue === undefined
                ? {}
                : { defaultChecked: defaultValue === option.value }
              : { checked: value === option.value })}
            onChange={(event) => {
              onChange?.(event);
              if (event.currentTarget.checked) onValueChange?.(option.value);
            }}
            onBlur={onBlur}
          />
          {option.label}
        </label>
      ))}
      <SelectionSlide />
    </div>
  );
}
