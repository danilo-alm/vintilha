import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollFade } from "./scroll-fade";

/** Route-level switch. `pills` for two-state filters, `tabs` for sections of an area. */
export function SegmentedNav({
  label,
  items,
  variant = "pills",
  className,
  scroll,
}: {
  label: string;
  items: {
    href: string;
    label: string;
    current: boolean;
    icon?: LucideIcon;
  }[];
  variant?: "pills" | "tabs";
  className?: string;
  scroll?: boolean;
}) {
  return (
    <nav aria-label={label} className={className}>
      <ul
        className={cn(
          "scroll-fade flex max-w-full overflow-x-auto [scrollbar-width:none]",
          variant === "pills"
            ? "w-fit gap-0.5 rounded-lg bg-subtle p-0.5"
            : "gap-1 border-b border-divider",
        )}
      >
        {items.map(({ href, label: name, current, icon: Icon }) => (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              scroll={scroll}
              aria-current={current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 px-3 text-[13px] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                variant === "pills"
                  ? "rounded-md pointer-fine:min-h-7 aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm"
                  : "-mb-px border-b-2 border-transparent pointer-fine:min-h-9 aria-[current=page]:border-primary aria-[current=page]:text-primary",
              )}
            >
              {Icon && (
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0",
                    variant === "tabs" && "max-sm:hidden",
                  )}
                />
              )}
              {name}
            </Link>
          </li>
        ))}
      </ul>
      <ScrollFade selector="ul" />
    </nav>
  );
}
