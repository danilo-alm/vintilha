"use client";

import { useId, type ReactNode } from "react";

/** Something that is on or off, with what it does written under its name. */
export function Switch({
  label,
  note,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  note?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={note ? `${id}-note` : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group -mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center justify-between gap-4 rounded-lg px-2 py-1.5 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="min-w-0">
        <span
          id={`${id}-label`}
          className="block text-sm leading-5 font-semibold"
        >
          {label}
        </span>
        {note && (
          <span
            id={`${id}-note`}
            className="block text-[13px] leading-[1.125rem] text-muted-foreground"
          >
            {note}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="flex h-7 w-12 shrink-0 items-center rounded-full bg-input p-0.5 transition-colors group-aria-checked:bg-primary forced-colors:border forced-colors:border-[ButtonBorder]"
      >
        <span className="size-6 rounded-full bg-card transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-primary-foreground forced-colors:bg-[ButtonText]" />
      </span>
    </button>
  );
}
