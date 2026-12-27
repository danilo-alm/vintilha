import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

/** A month further ahead: its name and what comes in and goes out, until its dates are asked for. */
export function AgendaFold({
  title,
  note,
  children,
}: {
  title: string;
  note: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="border-t border-divider py-1">
      <summary className="-mx-2 flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0">
          <span className="block text-[15px] leading-5 font-semibold">
            {title}
          </span>{" "}
          <span className="mt-0.5 block text-[13px] leading-[1.125rem] font-normal text-muted-foreground">
            {note}
          </span>
        </h2>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-primary transition-transform [details[open]>summary>&]:rotate-90"
        />
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
}
