import Link from "next/link";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { ScrollFade } from "./scroll-fade";
import { LinkAsked, SelectionSlide } from "./selection-slide";

/**
 * Level 2, the view: another way of seeing the same list, or a part of it. It goes in the title
 * line of the list it changes (`actions` of `Section` or `Panel`), never alone above the page. The
 * options stay in one line; what does not fit scrolls. The pages of an area use `AreaNav`.
 */
export function SegmentedNav({
  label,
  items,
  className,
  scroll,
  iconsOnly = false,
  fill = false,
}: {
  label: string;
  items: {
    href: string;
    label: string;
    current: boolean;
    icon?: IconComponent;
  }[];
  className?: string;
  scroll?: boolean;
  /** In a `PeriodBar`: the labels stay for screen readers and show from 26rem of container on. */
  iconsOnly?: boolean;
  /** Shares the whole width instead of hugging the names. */
  fill?: boolean;
}) {
  return (
    <nav
      aria-label={label}
      data-control="view"
      className={cn("max-w-full min-w-0", className)}
    >
      <ul
        className={cn(
          fill ? "w-full" : "w-fit",
          "scroll-fade relative isolate flex max-w-full gap-0.5 overflow-x-auto overscroll-x-contain rounded-control bg-subtle p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {items.map(({ href, label: name, current, icon: Icon }) => (
          <li key={href} className={fill ? "min-w-0 flex-1" : "shrink-0"}>
            <Link
              href={href}
              scroll={scroll}
              title={iconsOnly ? name : undefined}
              aria-current={current ? "page" : undefined}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-control px-3.5 text-center text-sm leading-4 font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-outline aria-[current=page]:ring-inset pointer-fine:min-h-8.5"
            >
              {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
              {iconsOnly ? (
                <span className="sr-only @min-[26rem]:not-sr-only">{name}</span>
              ) : (
                name
              )}
              <LinkAsked />
            </Link>
          </li>
        ))}
      </ul>
      <ScrollFade
        selector="ul"
        watch={items.find((item) => item.current)?.href}
      />
      <SelectionSlide selector="ul" name={label} />
    </nav>
  );
}
