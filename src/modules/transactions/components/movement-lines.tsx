"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { FieldError } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { Select, type SelectOption } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const row =
  "flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-start";

/** The answers of a form, two a row where there is room. */
export const answerLines =
  "-mx-2 min-w-0 @min-[34rem]:grid @min-[34rem]:grid-cols-2 @min-[34rem]:gap-x-4";
const line =
  "relative min-w-0 after:absolute after:inset-x-2 after:bottom-0 after:border-b after:border-divider";

function Answer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="grid min-w-0 flex-1 grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 @min-[34rem]:grid-cols-[auto_minmax(0,1fr)]">
      <span className="text-sm leading-5 text-muted-foreground">{label}</span>{" "}
      <span className="flex min-w-0 items-center gap-2 text-[15px] leading-5 font-medium @min-[34rem]:justify-end">
        {children}
      </span>
    </span>
  );
}

/** What is already answered, in one row that opens its menu at the first tap. */
export function MenuLine({
  name,
  label,
  help,
  options,
  value,
  onChoose,
  error,
  placeholder,
  children,
}: {
  /** Lets the form send the focus here. */
  name: string;
  label: string;
  help?: string;
  options: readonly SelectOption[];
  value: string;
  onChoose: (value: string) => void;
  error?: string | false;
  placeholder?: string;
  /** Replaces the name of the option, when there is more to say. */
  children?: ReactNode;
}) {
  const id = useId();
  const chosen = options.find((option) => option.value === value);
  return (
    <li className={line}>
      <div className="flex items-center">
        <Select
          data-focus={name}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          options={options}
          value={value}
          onValueChange={onChoose}
          className={cn(
            row,
            "min-w-0 flex-1 transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed data-[state=open]:bg-subtle",
          )}
          trigger={
            <>
              <Answer label={label}>
                {children ??
                  (chosen ? (
                    <>
                      {chosen.icon && (
                        <span aria-hidden="true" className="shrink-0">
                          {chosen.icon}
                        </span>
                      )}
                      <span className="truncate" title={chosen.label}>
                        {chosen.label}
                      </span>
                    </>
                  ) : (
                    <span className="text-primary">{placeholder}</span>
                  ))}
              </Answer>
              <ChevronDown
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
              />
            </>
          }
        />
        {help && <HelpPopover label={label}>{help}</HelpPopover>}
      </div>
      {error && (
        <FieldError id={id} className="mt-0 px-2 pb-2">
          {error}
        </FieldError>
      )}
    </li>
  );
}

/** An answer that cannot change here. */
export function FixedLine({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <li className={cn(line, row)}>
      <Answer label={label}>{children}</Answer>
    </li>
  );
}

const pill = (on: boolean) =>
  cn(
    "inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-3.5 text-start text-sm leading-5 font-semibold ring-inset transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 pointer-fine:min-h-10 [&_svg]:size-4 [&_svg]:shrink-0",
    on
      ? "bg-primary-soft text-primary ring-2 ring-primary"
      : "bg-subtle text-foreground hover:bg-subtle/70",
  );

/** A question with its likely answers at one tap; the menu at the end has all of them. */
export function PillLine({
  name,
  label,
  quick,
  options,
  value,
  onChoose,
  more,
  error,
}: {
  /** Lets the form send the focus here. */
  name: string;
  label: string;
  /** Values to show as pills. The chosen one joins them when it is not there. */
  quick: readonly string[];
  options: readonly SelectOption[];
  value: string;
  onChoose: (value: string) => void;
  /** What the menu with every option is called; it is absent when the pills have them all. */
  more: string;
  error?: string | false;
}) {
  const id = useId();
  const shown = (
    quick.includes(value) || !options.some((option) => option.value === value)
      ? quick
      : [value, ...quick].slice(0, Math.max(quick.length, 3))
  ).flatMap(
    (wanted) => options.find((option) => option.value === wanted) ?? [],
  );
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0">
      <p id={`${id}-label`} className="text-sm leading-5 font-semibold">
        {label}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {shown.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            className={pill(option.value === value)}
            onClick={() => onChoose(option.value)}
          >
            {option.icon && (
              <span aria-hidden="true" className="shrink-0">
                {option.icon}
              </span>
            )}
            <span className="min-w-0 truncate">{option.label}</span>
          </button>
        ))}
        {options.length > shown.length && (
          <Select
            data-focus={name}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            options={options}
            value={value}
            onValueChange={onChoose}
            className={pill(false)}
            trigger={
              <>
                <ChevronDown aria-hidden="true" />
                {more}
              </>
            }
          />
        )}
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
