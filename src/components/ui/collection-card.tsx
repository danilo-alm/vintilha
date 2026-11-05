import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import {
  InstitutionMark,
  institutionStyle,
} from "@/components/financial/institution-identity";
import { Card } from "./card";

/** A collection's identity, financial reading and next action have distinct areas. */
export function CollectionCard({
  id,
  href,
  title,
  subtitle,
  accent,
  secondaryAccent,
  logo,
  mark,
  badges,
  primary,
  footer,
  action,
}: {
  id: string;
  href: string;
  title: string;
  subtitle: ReactNode;
  accent?: string;
  secondaryAccent?: string;
  logo?: string;
  /** Replaces the institution mark when the item does not belong to an institution. */
  mark?: ReactNode;
  badges?: ReactNode;
  primary: ReactNode;
  footer?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="motion-rise group relative flex h-full min-w-0 flex-col overflow-hidden transition-[background-color,border-color,box-shadow,translate] hover:-translate-y-0.5 hover:border-primary/35 hover:bg-subtle/30 hover:shadow-md motion-reduce:hover:translate-y-0 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-primary">
      <span
        aria-hidden="true"
        className="institution-stripe block h-1 shrink-0"
        style={institutionStyle(accent, secondaryAccent)}
      />
      <div className="flex flex-1 flex-col gap-3 p-3.5">
        <div className="flex min-w-0 items-start gap-2.5">
          {mark ?? (
            <InstitutionMark
              accent={accent}
              secondaryAccent={secondaryAccent}
              logo={logo}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-start gap-1.5">
              <Link
                href={href}
                aria-label={title}
                aria-describedby={`${id}-meta ${id}-primary${footer ? ` ${id}-footer` : ""}${badges ? ` ${id}-badges` : ""}`}
                title={title}
                className="min-w-0 text-sm leading-5 font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-primary hover:underline"
              >
                <span className="line-clamp-2 [overflow-wrap:anywhere]">
                  {title}
                </span>
              </Link>
              {badges && (
                <div
                  id={`${id}-badges`}
                  className="flex h-5 shrink-0 items-center gap-1"
                >
                  {badges}
                </div>
              )}
            </div>
            <div
              id={`${id}-meta`}
              className="mt-0.5 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]"
            >
              {subtitle}
            </div>
          </div>
          <ChevronRight
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none"
          />
        </div>
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
          <div id={`${id}-primary`} className="min-w-0 flex-[1_1_auto]">
            {primary}
          </div>
          {action && <div className="relative z-10">{action}</div>}
        </div>
        {footer && (
          <div
            id={`${id}-footer`}
            className="mt-auto min-w-0 border-t border-divider pt-2 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]"
          >
            {footer}
          </div>
        )}
      </div>
    </Card>
  );
}
