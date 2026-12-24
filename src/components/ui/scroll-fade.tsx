"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { motionAllowed } from "@/lib/motion";

/**
 * Marks which edges of a horizontal scroller have more content, so `.scroll-fade` fades there
 * instead of looking cut off, and brings its current item into view. Render it inside
 * the scroller, or next to a `selector` target. Shows nothing; the content works without it.
 */
export function ScrollFade({
  selector,
  watch,
}: {
  selector?: string;
  /** Changes when the current item changes without a new pathname. */
  watch?: string;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  const seen = useRef(false);
  useEffect(() => {
    // The strip stays while its page changes: from then on it glides to the new item.
    const id = requestAnimationFrame(() => (seen.current = true));
    return () => cancelAnimationFrame(id);
  }, []);
  useLayoutEffect(() => {
    const parent = marker.current?.parentElement;
    const scroller = selector ? parent?.querySelector(selector) : parent;
    if (!scroller) return;
    const center = (element: Element | null) => {
      if (!element || scroller.scrollWidth <= scroller.clientWidth) return;
      const item = element.getBoundingClientRect();
      const box = scroller.getBoundingClientRect();
      const left =
        scroller.scrollLeft +
        item.left -
        box.left -
        (box.width - item.width) / 2;
      if (seen.current && motionAllowed())
        scroller.scrollTo({ left, behavior: "smooth" });
      else scroller.scrollLeft = left;
    };
    center(scroller.querySelector("[aria-current=page], [aria-selected=true]"));
    // Browsers do not always reveal the focused item here. Only for the keyboard: moving the strip
    // under a pressed pointer would lose the click.
    const reveal = (event: Event) => {
      const target = event.target as Element;
      if (target.matches(":focus-visible")) center(target);
    };
    const update = () => {
      const end =
        scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft;
      scroller.toggleAttribute("data-more-start", scroller.scrollLeft > 1);
      scroller.toggleAttribute("data-more-end", end > 1);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    scroller.addEventListener("focusin", reveal);
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      scroller.removeEventListener("focusin", reveal);
      observer.disconnect();
    };
  }, [pathname, selector, watch]);
  return <span ref={marker} hidden />;
}
