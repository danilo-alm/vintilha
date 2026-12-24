"use client";

import { useLayoutEffect, useRef } from "react";
import { mayMove, play, switchKeyframes } from "@/lib/motion";

/**
 * Put it inside the content that a choice changes (a month, a view). When `value` changes, the
 * element around it comes in from the side of the new choice: forwards from the right, backwards
 * from the left. The order is the one of `order`, or alphabetical, which is right for months. The
 * figures are already the new ones when it starts, and none is ever counted up.
 */
export function SwitchMotion({
  value,
  order,
}: {
  value: string;
  order?: readonly string[];
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const previous = useRef(value);
  useLayoutEffect(() => {
    const before = previous.current;
    if (before === value) return;
    previous.current = value;
    const content = marker.current?.parentElement;
    if (!content || !mayMove()) return;
    const direction = order
      ? order.indexOf(value) - order.indexOf(before)
      : value > before
        ? 1
        : -1;
    play(content, switchKeyframes(direction), "enter", "enter");
  });
  return <span ref={marker} hidden />;
}
