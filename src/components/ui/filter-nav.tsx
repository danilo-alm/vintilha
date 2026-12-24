import Link from "next/link";
import { Check, ListFilter } from "lucide-react";
import { cn } from "@/lib/utils";
import { ScrollFade } from "./scroll-fade";

/**
 * Narrows the list of the page to one kind of item. Separate chips after a filter icon, so that they
 * do not read as the tabs of an area (`AreaNav`) nor as another view (`SegmentedNav`). One line.
 */
export function FilterNav({
  label,
  items,
  className,
}: {
  label: string;
  items: { href: string; label: string; current: boolean }[];
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      data-control="filter"
      className={cn("max-w-full min-w-0", className)}
    >
      <ul className="scroll-fade flex items-center gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <li aria-hidden="true" className="shrink-0 pe-0.5">
          <ListFilter className="size-4 text-muted-foreground" />
        </li>
        {items.map(({ href, label: name, current }) => (
          <li key={href} className="shrink-0">
            <Link
              href={href}
              scroll={false}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-1.5 rounded-control border px-2.5 text-[13px] leading-4 font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-fine:min-h-8",
                current
                  ? "border-primary/40 bg-primary-soft text-primary"
                  : "border-divider bg-card text-foreground hover:bg-subtle",
              )}
            >
              <Check
                aria-hidden="true"
                className={cn(
                  "h-3.5 shrink-0 transition-[width,margin,opacity] duration-(--motion-move) ease-move",
                  current ? "w-3.5" : "-me-1.5 w-0 opacity-0",
                )}
              />
              {name}
            </Link>
          </li>
        ))}
      </ul>
      <ScrollFade
        selector="ul"
        watch={items.find((item) => item.current)?.href}
      />
    </nav>
  );
}
