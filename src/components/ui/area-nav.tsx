"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { areaList, areaScroller, areaStrip } from "./area-strip";
import { AreaSwipe } from "./area-swipe";
import { ScrollFade } from "./scroll-fade";
import { LinkAsked, SelectionSlide } from "./selection-slide";

const areaItem =
  "flex min-h-11 items-center justify-center gap-1.5 px-0.5 text-[13px] leading-4 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-[26rem]:px-0 max-[24rem]:text-xs max-[22.4rem]:tracking-[-0.04em] lg:border-b-2 lg:border-transparent lg:px-3 pointer-fine:lg:min-h-9";

/** Below `lg`, one bar as wide as a page of the strip, which goes with the finger (`AreaSwipe`). */
function AreaMark({ index, count }: { index: number; count: number }) {
  if (index < 0) return null;
  return (
    <span
      aria-hidden="true"
      data-area-mark=""
      className="pointer-events-none absolute bottom-0 left-0 border-b-2 border-primary lg:hidden"
      style={{
        width: `${100 / count}%`,
        transform: `translateX(calc((${index} + var(--area-shift, 0)) * 100%))`,
      }}
    />
  );
}

/**
 * Level 1, the area: the pages of one area, always in a single line. Below `lg` they divide the
 * width equally, and sliding the page to the side opens the neighbour (D-62). What does not fit
 * scrolls, with the current one brought into view.
 */
export function AreaNav({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; current: boolean }[];
}) {
  const router = useRouter();
  const strip = useRef<HTMLElement>(null);
  const index = items.findIndex((item) => item.current);
  const open = items[index]?.href;
  // Pressed, with its page still coming: the bar goes there already.
  const [asked, setAsked] = useState<string | null>(null);
  const marked = items.findIndex((item) => item.href === asked);
  return (
    <nav
      ref={strip}
      aria-label={label}
      data-control="area"
      className={areaStrip}
    >
      <div data-area-scroller="" className={areaScroller}>
        <div className="relative max-lg:w-max max-lg:min-w-full">
          <ul className={areaList}>
            {items.map(({ href, label: name, current }) => (
              <li key={href} className="lg:shrink-0">
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    areaItem,
                    "aria-[current=page]:text-foreground lg:aria-[current=page]:border-primary",
                  )}
                >
                  {name}
                  <LinkAsked
                    onChange={(on) =>
                      setAsked((now) => (on ? href : now === href ? null : now))
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
          <AreaMark index={marked < 0 ? index : marked} count={items.length} />
        </div>
      </div>
      <ScrollFade selector="[data-area-scroller]" watch={open} />
      <SelectionSlide selector="ul" name={label} />
      {open !== undefined && (
        <AreaSwipe
          strip={strip}
          items={items.map((item) => item.href)}
          current={open}
          onOpen={(href) => router.push(href, { scroll: false })}
          onNear={(href) => router.prefetch(href)}
        />
      )}
    </nav>
  );
}

/** The same level when the parts of the page have no address of their own. */
export function AreaTabs<Value extends string>({
  label,
  items,
  value,
  onValueChange,
  panelId,
}: {
  label: string;
  items: { value: Value; label: ReactNode; id: string }[];
  value: Value;
  onValueChange: (value: Value) => void;
  /** The `role="tabpanel"` element that the tabs switch. */
  panelId: string;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const next = {
      ArrowRight: (index + 1) % items.length,
      ArrowLeft: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onValueChange(items[next]!.value);
    tabs.current[next]?.focus();
  };
  return (
    <div ref={strip} data-control="area" className={areaStrip}>
      <div data-area-scroller="" className={areaScroller}>
        <div className="relative max-lg:w-max max-lg:min-w-full">
          <div role="tablist" aria-label={label} className={areaList}>
            {items.map((item, index) => (
              <button
                key={item.value}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                type="button"
                role="tab"
                id={item.id}
                aria-controls={panelId}
                aria-selected={value === item.value}
                tabIndex={value === item.value ? 0 : -1}
                className={cn(
                  areaItem,
                  "aria-selected:text-foreground lg:shrink-0 lg:aria-selected:border-primary",
                )}
                onClick={() => onValueChange(item.value)}
                onKeyDown={(event) => onKeyDown(event, index)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <AreaMark
            index={items.findIndex((item) => item.value === value)}
            count={items.length}
          />
        </div>
      </div>
      <ScrollFade selector="[data-area-scroller]" watch={value} />
      <SelectionSlide selector="[role=tablist]" />
      <AreaSwipe
        strip={strip}
        items={items.map((item) => item.value)}
        current={value}
        onOpen={(next) => onValueChange(next as Value)}
      />
    </div>
  );
}
