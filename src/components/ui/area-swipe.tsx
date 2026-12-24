"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  startsAtSystemEdge,
  swipeAxis,
  swipeNeighbour,
  swipeOffset,
  swipeTarget,
} from "@/lib/area-swipe";
import { alreadyMoved } from "@/lib/motion";

const Previews = createContext<Record<string, ReactNode>>({});

/** What each page of an area shows while it comes in: its own `loading.tsx`, by address. */
export function AreaPreviews({
  value,
  children,
}: {
  value: Record<string, ReactNode>;
  children: ReactNode;
}) {
  return <Previews.Provider value={value}>{children}</Previews.Provider>;
}

/** The layouts with the strip under the top bar; from `lg` on the tabs are only clicked. */
const phoneStrip = "(max-width: 63.999rem)";
const settle = 200;

/** What has its own use for a finger that moves sideways. */
const ownGesture =
  "input, textarea, select, [contenteditable=true], [role=slider], [role=combobox], [role=dialog], [role=menu], [role=listbox], [data-control=area], [data-chart-graphic], .recharts-wrapper, [data-no-swipe]";
const overlay =
  "dialog[open], [role=menu], [role=listbox]:not([hidden]), [role=dialog][aria-modal=true]";

function scrollsSideways(from: Element, main: Element) {
  for (
    let element: Element | null = from;
    element && element !== main;
    element = element.parentElement
  )
    if (
      element.scrollWidth > element.clientWidth + 1 &&
      /auto|scroll/u.test(getComputedStyle(element).overflowX)
    )
      return true;
  return false;
}

function isFree(target: Element, main: Element) {
  return (
    !target.closest(ownGesture) &&
    !document.querySelector(overlay) &&
    !document.querySelector(":popover-open") &&
    (window.visualViewport?.scale ?? 1) <= 1.01 &&
    !scrollsSideways(target, main)
  );
}

const hasSelection = () => !(window.getSelection()?.isCollapsed ?? true);

/**
 * Sliding the page to the side, on touch layouts, opens the neighbour page of the area. It is a
 * shortcut of the strip: it ends in the same `onOpen` that a tap does. While the finger moves, the
 * open page and the neighbour go with it through `--swipe` (`globals.css`), without rendering.
 */
export function AreaSwipe({
  strip,
  items,
  current,
  onOpen,
  onNear,
}: {
  strip: RefObject<HTMLElement | null>;
  /** The keys of the pages, in the order of the strip. */
  items: string[];
  current: string;
  onOpen: (key: string) => void;
  /** The neighbour started to show: time to fetch it. */
  onNear?: (key: string) => void;
}) {
  const previews = useContext(Previews);
  const [near, setNear] = useState<{
    key: string;
    side: 1 | -1;
    top: number;
    main: HTMLElement;
  } | null>(null);
  const place = useRef({ items, current, onOpen, onNear });
  useEffect(() => {
    place.current = { items, current, onOpen, onNear };
  });

  // Before the paint, or the new page would show for a moment where the finger left the old one.
  const reset = useRef<() => void>(undefined);
  useLayoutEffect(() => () => reset.current?.(), [current]);

  // The strip stays from one page to the next (`current` changes) or leaves with its page.
  useEffect(() => {
    const nav = strip.current;
    const main = nav?.closest<HTMLElement>("main");
    if (!nav || !main) return;
    const unsaved = new Set<HTMLFormElement>();
    let start: { x: number; y: number; id: number } | null = null;
    let axis: ReturnType<typeof swipeAxis> = null;
    let trail: { x: number; at: number }[] = [];
    let dx = 0;
    let shown: string | null = null;
    let leaving = false;
    let timer: number | undefined;

    const at = () => ({
      index: place.current.items.indexOf(place.current.current),
      count: place.current.items.length,
      width: main.clientWidth,
    });
    const still = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const move = (offset: number) => {
      main.style.setProperty("--swipe", `${offset}px`);
      nav.style.setProperty(
        "--area-shift",
        String(-offset / Math.max(1, main.clientWidth)),
      );
    };
    const clear = () => {
      window.clearTimeout(timer);
      // The page came in with the finger: it does not enter again.
      if (leaving) alreadyMoved();
      main.removeAttribute("data-swiping");
      nav.removeAttribute("data-swiping");
      main.style.removeProperty("--swipe");
      nav.style.removeProperty("--area-shift");
      shown = null;
      leaving = false;
      setNear(null);
    };
    const show = () => {
      const index = swipeNeighbour(dx, at());
      const key = index === null ? null : place.current.items[index]!;
      if (key === shown) return;
      shown = key;
      if (key === null) return setNear(null);
      place.current.onNear?.(key);
      const box = main.getBoundingClientRect();
      const bar = document.querySelector("header")?.getBoundingClientRect();
      setNear({
        key,
        side: dx < 0 ? 1 : -1,
        // A page opens at its top: that is what comes in, also when this one is scrolled down.
        top:
          Math.max(nav.getBoundingClientRect().bottom, bar?.bottom ?? 0) -
          box.top,
        main,
      });
    };
    const end = (target: number | null) => {
      start = null;
      if (axis !== "horizontal") return;
      axis = null;
      const key = target === null ? null : place.current.items[target]!;
      const open = () => {
        if (key === null) return clear();
        // The neighbour already covers the screen, so the page behind it can go to the top unseen.
        window.scrollTo(0, 0);
        const { top } = main.getBoundingClientRect();
        const under = nav.getBoundingClientRect().bottom - top;
        setNear((now) => now && { ...now, top: under });
        place.current.onOpen(key);
      };
      leaving = true;
      if (still()) return open();
      main.setAttribute("data-swiping", "settling");
      nav.setAttribute("data-swiping", "settling");
      move(key === null ? 0 : -Math.sign(target! - at().index) * at().width);
      timer = window.setTimeout(open, settle);
    };
    const onStart = (event: TouchEvent) => {
      if (event.touches.length > 1) return end(null);
      const touch = event.touches[0]!;
      const target = event.target as Element;
      if (
        leaving ||
        !(main.contains(target) || target.contains(main)) ||
        !window.matchMedia(phoneStrip).matches ||
        startsAtSystemEdge(touch.clientX, window.innerWidth) ||
        !isFree(target, main) ||
        hasSelection() ||
        [...unsaved].some(
          (form) => form.isConnected && !form.closest("dialog"),
        ) ||
        main.querySelector("form [role=alert]")
      )
        return;
      start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
      axis = null;
      dx = 0;
      trail = [];
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const { id, x: fromX, y: fromY } = start;
      const touch = [...event.touches].find((item) => item.identifier === id);
      if (!touch) return;
      const x = touch.clientX - fromX;
      if (axis === null) {
        axis = swipeAxis(x, touch.clientY - fromY);
        if (axis === null) return;
        if (axis === "vertical" || hasSelection() || !event.cancelable) {
          axis = null;
          start = null;
          return;
        }
        if (!still()) {
          main.setAttribute("data-swiping", "following");
          nav.setAttribute("data-swiping", "following");
        }
      }
      // From here on the finger is ours: the page must not scroll, nor the release count as a tap.
      event.preventDefault();
      dx = x;
      trail = [...trail, { x, at: event.timeStamp }].slice(-6);
      if (still()) return;
      show();
      move(swipeOffset(dx, at()));
    };
    const onEnd = (event: TouchEvent) => {
      if (!start) return;
      const last = trail.at(-1);
      const recent = trail.find((point) => event.timeStamp - point.at <= 100);
      const velocity =
        last && recent && last.at > recent.at
          ? (last.x - recent.x) / (last.at - recent.at)
          : 0;
      end(axis === "horizontal" ? swipeTarget(dx, velocity, at()) : null);
    };
    const onCancel = () => end(null);
    const onEdit = (event: Event) => {
      const form = (event.target as Element).closest("form");
      if (form) unsaved.add(form);
    };
    // Sent is no longer unsaved; when it fails, the alert inside the form keeps the page in place.
    const onSubmit = (event: Event) =>
      unsaved.delete(event.target as HTMLFormElement);

    reset.current = clear;
    // On the document: a short page ends before the screen does, and the finger may be below it.
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onCancel);
    main.addEventListener("input", onEdit);
    main.addEventListener("change", onEdit);
    main.addEventListener("submit", onSubmit);
    window.addEventListener("popstate", clear);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      main.removeEventListener("input", onEdit);
      main.removeEventListener("change", onEdit);
      main.removeEventListener("submit", onSubmit);
      window.removeEventListener("popstate", clear);
      clear();
    };
  }, [strip, current]);

  return (
    near &&
    createPortal(
      <div
        aria-hidden="true"
        inert
        data-swipe-neighbour={near.side === 1 ? "next" : "previous"}
        style={{ top: near.top }}
      >
        {previews[near.key]}
      </div>,
      near.main,
    )
  );
}
