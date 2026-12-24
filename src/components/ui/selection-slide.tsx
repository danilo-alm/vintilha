"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { useLinkStatus } from "next/link";
import { slideSelection } from "@/lib/slide-selection";

/**
 * Makes the selection of the set beside it slide (`slideSelection`). Shows nothing. `name` is for a
 * set of links that may leave with its page and come back in the next: it continues from there.
 */
export function SelectionSlide({
  selector,
  name,
}: {
  /** The set, from the parent of this component; without it, the parent itself. */
  selector?: string;
  name?: string;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const parent = marker.current?.parentElement;
    const set = selector
      ? parent?.querySelector<HTMLElement>(selector)
      : parent;
    return set ? slideSelection(set, name) : undefined;
  }, [selector, name]);
  return <span ref={marker} hidden />;
}

/** Inside a `<Link>` of a set: it was pressed and its page is still coming. */
export function LinkAsked({
  onChange,
}: {
  onChange?: (asked: boolean) => void;
}) {
  const { pending } = useLinkStatus();
  const tell = useRef(onChange);
  useEffect(() => {
    tell.current = onChange;
  });
  useEffect(() => {
    if (!pending) return;
    tell.current?.(true);
    return () => tell.current?.(false);
  }, [pending]);
  return pending ? <span hidden data-asked="" /> : null;
}
