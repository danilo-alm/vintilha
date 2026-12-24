"use client";

import { useLayoutEffect, useRef } from "react";
import { mayMove, play, type MotionCurve, type MotionJob } from "./motion";

/**
 * Moves an element when `value` changes while it is on the page, never when it appears. `keyframes`
 * receives the previous value and answers null when the change deserves no movement.
 */
export function useChangeMotion<Target extends Element, Value>(
  value: Value,
  keyframes: (previous: Value) => Keyframe[] | null,
  job: MotionJob,
  curve: MotionCurve = "enter",
) {
  const target = useRef<Target>(null);
  const previous = useRef(value);
  useLayoutEffect(() => {
    const before = previous.current;
    if (Object.is(before, value)) return;
    previous.current = value;
    const frames = mayMove() && keyframes(before);
    if (target.current && frames) play(target.current, frames, job, curve);
  });
  return target;
}
