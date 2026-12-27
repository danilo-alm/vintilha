import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import {
  InstitutionMark,
  institutionStyle,
} from "@/components/financial/institution-identity";
import { cn } from "@/lib/utils";
import { Card } from "./card";
import type { IconComponent } from "@/components/icons";

/** A collection's identity, financial reading and next action have distinct areas. */
export function CollectionCard({
  id,
  href,
  title,
  subtitle,
  accent,
  secondaryAccent,
  logo,
  icon,
  mark,
  badges,
  primary,
  footer,
  action,
  level = false,
}: {
  id: string;
  href: string;
  title: string;
  subtitle: ReactNode;
  accent?: string;
  secondaryAccent?: string;
  logo?: string;
  /** What the item is, when there is no logo to show. */
  icon?: IconComponent;
  /** Replaces the institution mark when the item does not belong to an institution. */
  mark?: ReactNode;
  badges?: ReactNode;
  primary?: ReactNode;
  footer?: ReactNode;
  action?: ReactNode;
  /** One line of text beside the action: both stand on the same middle. */
  level?: boolean;
}) {
  return (
    <Card className="motion-rise group relative flex h-full min-w-0 flex-col overflow-hidden transition-colors hover:bg-[color-mix(in_srgb,var(--subtle)_60%,var(--card))] has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-primary">
      {accent && (
        <span
          aria-hidden="true"
          className="institution-stripe absolute inset-x-0 top-0 h-[3px]"
          style={institutionStyle(accent, secondaryAccent)}
        />
      )}
      <div className="flex flex-1 gap-2.5 p-4">
        <div className="shrink-0 max-[22.4rem]:w-9">
          {mark ?? (
            <InstitutionMark
              accent={accent}
              secondaryAccent={secondaryAccent}
              logo={logo}
              icon={icon}
            />
          )}
        </div>
        {/* One column of text: the figure and its shape start under the name, not under the mark. The
            narrowest phones have no room for that, and an amount does not break. */}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="min-w-0 max-[22.4rem]:min-h-9">
            <div className="flex min-w-0 items-center gap-1.5">
              <Link
                href={href}
                aria-label={title}
                aria-describedby={`${id}-meta${primary ? ` ${id}-primary` : ""}${footer ? ` ${id}-footer` : ""}${badges ? ` ${id}-badges` : ""}`}
                title={title}
                className="min-w-0 text-sm leading-5 font-semibold transition-colors group-hover:text-primary after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
              >
                <span className="block truncate">{title}</span>
              </Link>
              {badges && (
                <div
                  id={`${id}-badges`}
                  className="flex h-5 shrink-0 items-center gap-1"
                >
                  {badges}
                </div>
              )}
              <ChevronRight
                aria-hidden="true"
                className="size-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none max-md:ms-auto"
              />
            </div>
            <div
              id={`${id}-meta`}
              className="mt-0.5 truncate text-xs leading-4 text-muted-foreground"
            >
              {subtitle}
            </div>
          </div>
          {(primary || action) && (
            <div
              className={cn(
                "flex min-w-0 flex-wrap justify-between gap-2 max-[22.4rem]:-ms-11.5",
                level ? "items-center" : "items-end",
              )}
            >
              <div id={`${id}-primary`} className="min-w-0 flex-[1_1_auto]">
                {primary}
              </div>
              {action && <div className="relative z-10">{action}</div>}
            </div>
          )}
          {footer && (
            <div
              id={`${id}-footer`}
              className="mt-auto min-w-0 max-[22.4rem]:-ms-11.5 text-xs leading-4 text-muted-foreground [overflow-wrap:anywhere]"
            >
              {footer}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
