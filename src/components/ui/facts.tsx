import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** What is known about one record, a line for each answer. */
export function Facts({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <dl
      data-slot="facts"
      className={cn(
        "[&>*]:border-b [&>*]:border-divider [&>*:last-child]:border-b-0",
        className,
      )}
    >
      {children}
    </dl>
  );
}

/** One answer; with `href` the whole line leads there. */
export function Fact({
  label,
  href,
  aside,
  hint,
  children,
}: {
  label: ReactNode;
  href?: string;
  /** At the end of the line, such as the value of that side. */
  aside?: ReactNode;
  /** Under the answer. */
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex min-h-12 items-center gap-3 py-2.5",
        href &&
          "transition-colors hover:text-primary has-focus-visible:outline-2 has-focus-visible:outline-ring",
      )}
    >
      <dt className="w-26 shrink-0 text-sm leading-5 text-muted-foreground sm:w-33.5">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
        {href ? (
          <Link
            href={href}
            className="flex min-w-0 items-center gap-2 after:absolute after:inset-0 focus-visible:outline-none"
          >
            {children}
          </Link>
        ) : (
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {children}
          </span>
        )}
        {hint && (
          <span className="mt-0.5 block text-[13px] leading-[1.125rem] font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </dd>
      {(aside || href) && (
        <dd className="flex shrink-0 items-center gap-3 text-end">
          {aside && <span>{aside}</span>}
          {href && (
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
          )}
        </dd>
      )}
    </div>
  );
}
