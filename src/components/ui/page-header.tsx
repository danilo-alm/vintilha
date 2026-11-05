import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { HelpPopover } from "./help-popover";

/** One page title per screen, with a consistent scale, description and action slot. */
export function PageHeader({
  title,
  description,
  actions,
  back,
  meta,
  id,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
  meta?: ReactNode;
  id?: string;
}) {
  return (
    <header className="mb-5">
      {back && (
        <Link
          href={back.href}
          className="mb-1 inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-muted-foreground hover:text-primary pointer-fine:min-h-7"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-[1_1_auto] sm:flex-1 sm:basis-72">
          <div className="flex min-w-0 items-center gap-1">
            <h1
              id={id}
              tabIndex={id ? -1 : undefined}
              className="min-w-0 text-2xl leading-8 font-semibold tracking-tight break-words"
            >
              {title}
            </h1>
            {description && (
              <HelpPopover label={title}>{description}</HelpPopover>
            )}
          </div>
          {meta && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {meta}
            </div>
          )}
        </div>
        {actions && (
          <div className="page-actions flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}
