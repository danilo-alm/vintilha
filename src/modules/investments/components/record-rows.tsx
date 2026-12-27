"use client";

import { useId, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { HelpPopover } from "@/components/ui/help-popover";

/** One record of the asset: the whole line opens its details, where it is changed or deleted. */
export function RecordRow({
  title,
  value,
  note,
  onOpen,
  children,
}: {
  title: ReactNode;
  value: ReactNode;
  /** Text is cut when long; pass a node when it holds an amount, which never is. */
  note: ReactNode;
  /** Receives the line, for the dialog to give the focus back near it. */
  onOpen: (line: HTMLElement) => void;
  /** What needs attention or has its own action, below the line. */
  children?: ReactNode;
}) {
  return (
    <li className="text-[13px]">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => onOpen(event.currentTarget)}
        className="flex min-h-11 w-full items-center gap-2 px-4 py-2.5 text-start transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-medium">
              {title}
            </span>{" "}
            <span className="ms-auto">{value}</span>
          </span>{" "}
          <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
            {typeof note === "string" ? (
              <span className="block truncate">{note}</span>
            ) : (
              note
            )}
          </span>
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
      </button>
      {children}
    </li>
  );
}

/** A kind of record that has nothing yet: one line, with the way to start it. */
export function EmptyRecord({
  title,
  help,
  note,
  action,
}: {
  title: string;
  help: ReactNode;
  note: string;
  action?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex min-h-16 items-center gap-3 px-4 py-3"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1">
          <h2 id={id} className="min-w-0 text-[15px] leading-5 font-semibold">
            {title}
          </h2>
          <HelpPopover label={title}>{help}</HelpPopover>
        </div>
        <p role="note" className="text-[13px] leading-5 text-muted-foreground">
          {note}
        </p>
      </div>
      {action}
    </section>
  );
}
