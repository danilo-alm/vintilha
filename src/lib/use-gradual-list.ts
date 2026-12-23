"use client";

import { useEffect, useState } from "react";

const step = 30;
/** Rows already open by list, so that the browser's Back finds the page as tall as it was. */
const opened = new Map<string, number>();

/**
 * A long list shown in steps: the next one opens when the end comes near, or by its button. Without
 * a `key` the whole list is shown. Nothing here filters: totals and selection use every item.
 */
export function useGradualList<T>(items: readonly T[], key?: string) {
  const [state, setState] = useState({ key, count: opened.get(key ?? "") });
  const count =
    (state.key === key ? state.count : opened.get(key ?? "")) ?? step;
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const left = key === undefined ? 0 : Math.max(0, items.length - count);
  const show = () => {
    if (key === undefined) return;
    opened.set(key, count + step);
    setState({ key, count: count + step });
  };
  useEffect(() => {
    if (!button || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || key === undefined) return;
        opened.set(key, count + step);
        setState({ key, count: count + step });
      },
      { rootMargin: "600px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [button, count, key]);
  return {
    shown: left > 0 ? items.slice(0, count) : items,
    left,
    show,
    setButton,
  };
}
