"use client";

import { useEffect, useRef } from "react";

/**
 * While `exiting`, waits for the element's own CSS animations (its `::backdrop` included) and then
 * calls `onExited`. It reads what the styles actually declare, so reduced motion, an element hidden
 * by a breakpoint and an environment without the API all finish at once, with no timer to keep in
 * step with the stylesheet. Descendants are ignored: a spinner inside would never finish.
 */
export function useExitAnimation(
  element: Element | null,
  exiting: boolean,
  onExited: () => void,
) {
  const done = useRef(onExited);
  useEffect(() => {
    done.current = onExited;
  });
  useEffect(() => {
    if (!exiting) return;
    let cancelled = false;
    const animations = (
      element?.getAnimations?.({ subtree: true }) ?? []
    ).filter(
      (animation) =>
        (animation.effect as KeyframeEffect | null)?.target === element,
    );
    void Promise.allSettled(
      animations.map((animation) => animation.finished),
    ).then(() => {
      if (!cancelled) done.current();
    });
    return () => {
      cancelled = true;
    };
  }, [element, exiting]);
}
