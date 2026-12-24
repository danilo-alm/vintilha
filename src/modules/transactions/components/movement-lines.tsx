"use client";

import { useId, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { FieldError } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { Select, type SelectOption } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const row =
  "flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-start";

function Answer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="grid min-w-0 flex-1 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3 @sm:grid-cols-[7rem_minmax(0,1fr)]">
      <span className="text-[13px] leading-5 text-muted-foreground">
        {label}
      </span>{" "}
      <span className="flex min-w-0 items-center gap-2 text-sm leading-5 font-medium">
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
    <li>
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
                className="size-4 shrink-0 text-primary"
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
    <li className={row}>
      <Answer label={label}>{children}</Answer>
    </li>
  );
}
