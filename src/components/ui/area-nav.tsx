"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import {
  areaList,
  areaRow,
  areaScroller,
  areaStrip,
  areaTop,
} from "./area-strip";
import { AreaSwipe } from "./area-swipe";
import { ScrollFade } from "./scroll-fade";
import { PageHeader } from "./page-header";
import { LinkAsked } from "./selection-slide";

const areaItem =
  "flex min-h-11 items-center justify-center gap-1.5 pt-0.5 text-[15px] leading-5 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-[24rem]:text-sm";
const areaItemOn = "font-semibold text-foreground";

export interface AreaItem {
  href: string;
  label: string;
  /** On a phone, where the strip has less room. */
  short?: string;
  current: boolean;
}

interface Place {
  x: number;
  width: number;
}

/**
 * The line under the open page. It measures the names, so that it can travel from one to the next
 * and go with the finger (`AreaSwipe`); before the first measure the item draws its own.
 */
function AreaMark({
  index,
  onReady,
}: {
  index: number;
  onReady: (ready: boolean) => void;
}) {
  const mark = useRef<HTMLSpanElement>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  useLayoutEffect(() => {
    const list = mark.current?.previousElementSibling;
    if (!list || typeof ResizeObserver === "undefined") return;
    const measure = () =>
      setPlaces(
        Array.from(list.children, (item) => ({
          x: (item as HTMLElement).offsetLeft,
          width: (item as HTMLElement).offsetWidth,
        })),
      );
    measure();
    const observer = new ResizeObserver(measure);
    for (const item of list.children) observer.observe(item);
    return () => observer.disconnect();
  }, []);
  const at = places[index];
  const ready = Boolean(at?.width);
  useLayoutEffect(() => onReady(ready), [onReady, ready]);
  const next = places[index + 1] ?? at;
  const previous = places[index - 1] ?? at;
  const along = (key: keyof Place) =>
    `calc(${at![key]}px + max(var(--area-shift, 0), 0) * ${next![key] - at![key]}px + max(var(--area-shift, 0) * -1, 0) * ${previous![key] - at![key]}px)`;
  return (
    <span
      ref={mark}
      aria-hidden="true"
      data-area-mark=""
      hidden={!ready}
      className="pointer-events-none absolute bottom-0 left-0 h-[3px] bg-primary forced-colors:bg-[Highlight]"
      style={
        ready
          ? { width: along("width"), transform: `translateX(${along("x")})` }
          : undefined
      }
    />
  );
}

/** Without the measure (no script yet), the open item carries the line itself. */
const ownLine = "shadow-[inset_0_-3px_0_var(--primary)]";

/**
 * Level 1, the area: the pages of one area, always in a single line. Below `lg`, sliding the
 * page to the side opens the neighbour (D-62). What does not fit scrolls, with the current one
 * brought into view.
 */
export function AreaNav({
  label,
  items,
  className = areaTop,
}: {
  label: string;
  items: AreaItem[];
  className?: string;
}) {
  const router = useRouter();
  const strip = useRef<HTMLElement>(null);
  const index = items.findIndex((item) => item.current);
  const open = items[index]?.href;
  // Pressed, with its page still coming: the bar goes there already.
  const [asked, setAsked] = useState<string | null>(null);
  const marked = items.findIndex((item) => item.href === asked);
  const [measured, setMeasured] = useState(false);
  return (
    <nav
      ref={strip}
      aria-label={label}
      data-control="area"
      className={cn(areaStrip, className)}
    >
      <div data-area-scroller="" className={areaScroller}>
        <div className="relative w-max min-w-full">
          <ul className={areaList}>
            {items.map(({ href, label: name, short, current }) => (
              <li key={href} className="shrink-0">
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    areaItem,
                    current && areaItemOn,
                    current && !measured && ownLine,
                  )}
                >
                  {short ? (
                    <>
                      <span className="sm:hidden">{short}</span>
                      <span className="max-sm:hidden">{name}</span>
                    </>
                  ) : (
                    name
                  )}
                  <LinkAsked
                    onChange={(on) =>
                      setAsked((now) => (on ? href : now === href ? null : now))
                    }
                  />
                </Link>
              </li>
            ))}
          </ul>
          <AreaMark index={marked < 0 ? index : marked} onReady={setMeasured} />
        </div>
      </div>
      <ScrollFade selector="[data-area-scroller]" watch={open} />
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

/**
 * The top of an area with several pages: one title for all of them, and the strip under it. The
 * whole piece stays while the pages slide (`globals.css`).
 */
export function AreaHead({
  title,
  description,
  actions,
  label = title,
  items,
  period,
  id,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Name of the strip. */
  label?: string;
  items: AreaItem[];
  /** The month of the page, on the line of the strip; on a phone the page gives it its own line. */
  period?: ReactNode;
  id?: string;
  className?: string;
}) {
  return (
    <div data-area-head="" className={cn("mb-3 sm:mb-4", className)}>
      <PageHeader
        id={id}
        title={title}
        description={description}
        actions={actions}
      />
      <div className={areaRow}>
        <AreaNav label={label} items={items} className="flex-1" />
        {period && <div className="shrink-0 max-sm:hidden">{period}</div>}
      </div>
    </div>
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
  const [measured, setMeasured] = useState(false);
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
    <div ref={strip} data-control="area" className={cn(areaStrip, areaTop)}>
      <div data-area-scroller="" className={areaScroller}>
        <div className="relative w-max min-w-full">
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
                  "shrink-0",
                  value === item.value && areaItemOn,
                  value === item.value && !measured && ownLine,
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
            onReady={setMeasured}
          />
        </div>
      </div>
      <ScrollFade selector="[data-area-scroller]" watch={value} />
      <AreaSwipe
        strip={strip}
        items={items.map((item) => item.value)}
        current={value}
        onOpen={(next) => onValueChange(next as Value)}
      />
    </div>
  );
}
