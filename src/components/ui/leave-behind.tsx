"use client";

import { useLayoutEffect, useRef } from "react";
import { leaveBehind } from "@/lib/motion";

/** Inside a `motion-panel` that is removed at once: the panel is still seen closing. */
export function LeaveBehind() {
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const panel = marker.current?.parentElement;
    return () => {
      if (panel) leaveBehind(panel);
    };
  }, []);
  return <span ref={marker} hidden />;
}
