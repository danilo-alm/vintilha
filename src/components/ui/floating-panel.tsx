"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { fieldPanel } from "./field-styles";

const margin = 12;
const gap = 4;
const minimumRoom = 240;
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Panel anchored to a field, in fixed position so no scrolling ancestor cuts it. Mounts inside the
 * nearest `<dialog>`, which is the only place a modal's top layer lets it show; flips above the
 * field when there is more room there and scrolls by itself when the viewport is too short.
 * Keyboard handling belongs to the content, except that focus cannot leave by pointer.
 */
export function FloatingPanel({
  anchor,
  label,
  onDismiss,
  className,
  children,
}: {
  anchor: HTMLElement;
  label: string;
  /** A press outside the panel and the anchor. */
  onDismiss: () => void;
  className?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useIsomorphicLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const place = () => {
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight =
        window.visualViewport?.height ?? window.innerHeight;
      const box = anchor.getBoundingClientRect();
      element.style.maxHeight = `${viewportHeight - margin * 2}px`;
      const { width, height: natural } = element.getBoundingClientRect();
      const below = viewportHeight - box.bottom - gap - margin;
      const above = box.top - gap - margin;
      const flip = natural > below && above > below;
      const room = flip ? above : below;
      // The panel scrolls rather than covering its own field, while the side still has usable room.
      const height = natural > room && room >= minimumRoom ? room : natural;
      element.style.maxHeight = `${height}px`;
      const top = flip
        ? Math.max(margin, box.top - gap - height)
        : Math.max(
            margin,
            Math.min(box.bottom + gap, viewportHeight - margin - height),
          );
      const rightToLeft = getComputedStyle(anchor).direction === "rtl";
      const left = Math.max(
        margin,
        Math.min(
          rightToLeft ? box.right - width : box.left,
          viewportWidth - margin - width,
        ),
      );
      element.style.top = `${top}px`;
      element.style.left = `${left}px`;
    };
    // Placing measures at full height, which would reset the panel's own scroll position.
    const onScroll = (event: Event) => {
      if (!element.contains(event.target as Node)) place();
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [anchor]);
  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.contains(target))
        dismiss.current();
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [anchor]);
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      className={cn(
        "motion-panel fixed z-50 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain",
        fieldPanel,
        className,
      )}
    >
      {children}
    </div>,
    anchor.closest("dialog") ?? document.body,
  );
}
