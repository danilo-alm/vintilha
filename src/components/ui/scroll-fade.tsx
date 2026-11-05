"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Marks which edges of a horizontal scroller have more content, so `.scroll-fade` fades there
 * instead of looking cut off, and brings its `[aria-current=page]` item into view. Render it inside
 * the scroller, or next to a `selector` target. Shows nothing; the content works without it.
 */
export function ScrollFade({ selector }: { selector?: string }) {
  const marker = useRef<HTMLSpanElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    const parent = marker.current?.parentElement;
    const scroller = selector ? parent?.querySelector(selector) : parent;
    if (!scroller) return;
    const current = scroller.querySelector("[aria-current=page]");
    if (current && scroller.scrollWidth > scroller.clientWidth) {
      const item = current.getBoundingClientRect();
      const box = scroller.getBoundingClientRect();
      scroller.scrollLeft +=
        item.left - box.left - (box.width - item.width) / 2;
    }
    const update = () => {
      const end =
        scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft;
      scroller.toggleAttribute("data-more-start", scroller.scrollLeft > 1);
      scroller.toggleAttribute("data-more-end", end > 1);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [pathname, selector]);
  return <span ref={marker} hidden />;
}
