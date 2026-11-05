"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Reveals secondary content (captures, the trail) the first time it scrolls
 * into view. Copy is never wrapped in this: readers of a financial page should
 * not wait for the words.
 *
 * Without JavaScript, observer support or motion, nothing is ever hidden: only
 * this effect can mark an element as pending, and it never does so for what is
 * already on screen.
 */
export function ScrollReveal({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = element.current;
    if (!target || !("IntersectionObserver" in window)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer: IntersectionObserver | undefined;
    const watch = () => {
      observer?.disconnect();
      if (motion.matches) {
        target.dataset.reveal = "static";
        return;
      }
      // Effects can run again on the same element: resume a pending reveal.
      if (target.dataset.reveal === "") {
        const { top, bottom } = target.getBoundingClientRect();
        target.dataset.reveal =
          top < window.innerHeight && bottom > 0 ? "static" : "pending";
      }
      if (target.dataset.reveal !== "pending") return;
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          target.dataset.reveal = "done";
          observer?.disconnect();
        },
        { threshold: 0.12 },
      );
      observer.observe(target);
    };
    watch();
    motion.addEventListener("change", watch);
    return () => {
      observer?.disconnect();
      motion.removeEventListener("change", watch);
    };
  }, []);
  return (
    <div ref={element} className={className} data-reveal="">
      {children}
    </div>
  );
}
