import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { HelpPopover } from "./help-popover";

/** One page title per screen, with a consistent scale, description and action slot. */
export function PageHeader({
  title,
  description,
  actions,
  after,
  back,
  meta,
  mark,
  id,
}: {
  title: string;
  /** Logo of what the page is about, before its name. */
  mark?: ReactNode;
  description?: string;
  actions?: ReactNode;
  /** What the whole page answers for, such as its month: beside the title, or under it on a phone. */
  after?: ReactNode;
  back?: { href: string; label: string };
  meta?: ReactNode;
  id?: string;
}) {
  return (
    <header className="mb-3 sm:mb-4">
      {back && (
        <Link
          href={back.href}
          className="mb-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-primary pointer-fine:min-h-7"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-2 sm:gap-x-4">
        <div
          className={cn(
            "min-w-0",
            after
              ? "max-sm:basis-full"
              : "flex-[9999_1_auto] sm:flex-1 sm:basis-72",
          )}
        >
          <div
            className={cn(
              "min-w-0 leading-8",
              mark && "flex items-center gap-3",
            )}
          >
            {mark}
            {/* Inline, so that the help follows the last word of a title of two lines. The room of
                the icon belongs to the title: the icon itself adds no width, and never wraps alone. */}
            <h1
              id={id}
              tabIndex={id ? -1 : undefined}
              className={cn(
                "inline text-2xl leading-8 font-semibold tracking-[-0.01em] break-words",
                description && "pe-7",
              )}
            >
              {title}
            </h1>
            {description && (
              // The finger keeps its 44 px, but the blank around the icon takes no room from the title.
              <HelpPopover
                label={title}
                className="-my-1.5 -ms-9 -me-2 align-baseline pointer-fine:my-0 pointer-fine:-ms-6 pointer-fine:me-0"
              >
                {description}
              </HelpPopover>
            )}
          </div>
          {meta && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {meta}
            </div>
          )}
        </div>
        {after && <div className="-ms-2.5 shrink-0 sm:me-auto">{after}</div>}
        {actions && (
          <div
            className={cn(
              "flex min-w-0 max-w-full flex-wrap items-center gap-2 whitespace-nowrap",
              after ? "ms-auto" : "page-actions action-row max-sm:grow",
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
