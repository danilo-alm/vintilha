"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { fieldPanel } from "./field-styles";
import { LeaveBehind } from "./leave-behind";

const margin = 12;
const gap = 4;
const minimumRoom = 240;
const listHeight = 224;
const listRoom = 96;
const clearance = 24;
/** Both borders of the list, which its scroll height leaves out. */
const border = 2;
const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * How tall a list of suggestions is. `limit` is the room it has. It stops short of an edge it would
 * barely cross, or passes it by a clear margin, and a list that scrolls ends in the middle of an
 * option, which is what tells that there is more.
 */
export function suggestionsHeight({
  natural,
  limit,
  top,
  edge,
  options,
}: {
  natural: number;
  limit: number;
  /** Where the list starts, and the lower edge of the dialog around it. */
  top: number;
  edge: number | null;
  options: readonly { top: number; height: number }[];
}) {
  const inside = edge === null ? limit : edge - margin - top;
  const crossing =
    edge !== null &&
    top + Math.min(natural, limit) > edge - margin &&
    top + Math.min(natural, limit) < edge + clearance;
  const room = crossing && inside >= listRoom ? inside : limit;
  if (natural <= room) return natural;
  const last = options.findLast((item) => item.top + item.height / 2 <= room);
  return last ? last.top + last.height / 2 : room;
}

/**
 * Places a fixed panel beside a field: flips above when there is more room there and scrolls by
 * itself when the viewport is too short. As a `list` it takes the width of the field and stays short.
 */
export function useFloatingPlacement(
  panelRef: RefObject<HTMLElement | null>,
  anchor: HTMLElement | null,
  list = false,
) {
  useIsomorphicLayoutEffect(() => {
    const element = panelRef.current;
    if (!element || !anchor) return;
    const place = () => {
      const viewportWidth = document.documentElement.clientWidth;
      const viewportHeight =
        window.visualViewport?.height ?? window.innerHeight;
      const box = anchor.getBoundingClientRect();
      if (list) element.style.width = `${box.width}px`;
      element.style.maxHeight = `${Math.min(viewportHeight - margin * 2, list ? listHeight : Infinity)}px`;
      const { width, height: natural } = element.getBoundingClientRect();
      const below = viewportHeight - box.bottom - gap - margin;
      const above = box.top - gap - margin;
      const flip = natural > below && above > below;
      const room = flip ? above : below;
      // The panel scrolls rather than covering its own field, while the side still has usable room.
      const fits =
        natural > room && room >= (list ? listRoom : minimumRoom)
          ? room
          : natural;
      const height =
        list && !flip
          ? suggestionsHeight({
              natural: element.scrollHeight + border,
              limit: fits,
              top: box.bottom + gap,
              edge:
                anchor.closest("dialog")?.getBoundingClientRect().bottom ??
                null,
              options: Array.from(element.children, (item) => ({
                top: (item as HTMLElement).offsetTop,
                height: (item as HTMLElement).offsetHeight,
              })),
            })
          : fits;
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
  }, [panelRef, anchor, list]);
}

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
  useFloatingPlacement(panel, anchor);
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
      <LeaveBehind />
    </div>,
    anchor.closest("dialog") ?? document.body,
  );
}
