import { motion } from "@/design/tokens";

/**
 * Movement that CSS alone cannot describe, because it depends on where something was. Everything
 * here only decorates: the page is already in its final state when it runs, nothing waits for it,
 * and without the Web Animations API or with reduced motion it does nothing.
 */
export type MotionJob = keyof typeof motion.durations;
export type MotionCurve = keyof typeof motion.curves;

export const motionAllowed = () =>
  typeof window !== "undefined" &&
  typeof window.Element.prototype.animate === "function" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function play(
  element: Element,
  keyframes: Keyframe[],
  job: MotionJob,
  curve: MotionCurve,
  /** Waits for another movement to end first, already in its starting place. */
  after?: MotionJob,
): Animation | null {
  if (!motionAllowed()) return null;
  return element.animate(keyframes, {
    duration: motion.durations[job],
    ...(after && { delay: motion.durations[after], fill: "backwards" }),
    easing: `cubic-bezier(${motion.curves[curve].join(",")})`,
  });
}

/** What a content that takes the place of another does; `direction` says from which side it comes. */
export const switchKeyframes = (direction: number): Keyframe[] => [
  {
    opacity: 0,
    transform: `translateX(${Math.sign(direction) * motion.distances.switch}px)`,
  },
  { opacity: 1, transform: "none" },
];

/**
 * A copy of something that already left, only to be seen leaving: no name, no focus, no pointer. It
 * may carry amounts, so hiding the values removes every one at once (`clearGhosts`).
 */
export function ghostOf(element: HTMLElement): HTMLElement {
  const ghost = element.cloneNode(true) as HTMLElement;
  for (const item of [ghost, ...ghost.querySelectorAll<HTMLElement>("*")])
    for (const name of ["id", "name", "for", "role", "aria-label", "tabindex"])
      item.removeAttribute(name);
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("data-ghost", "");
  ghost.setAttribute("inert", "");
  return ghost;
}

/**
 * For a panel that React removes with no exit of its own: call it from the cleanup of a layout
 * effect. If the panel really left, a copy plays its closing animation in the same place.
 */
export function leaveBehind(element: HTMLElement) {
  if (!motionAllowed()) return;
  // What holds the panel may leave with it.
  const holders: Element[] = [];
  for (let up = element.parentElement; up; up = up.parentElement)
    holders.push(up);
  const { top, left, width, height } = element.getBoundingClientRect();
  const scrolls = [element, ...element.querySelectorAll("*")].map(
    (item) => item.scrollTop,
  );
  // React also runs cleanups for elements that stay; only afterwards is it known.
  queueMicrotask(() => {
    const parent = holders.find((holder) => holder.isConnected);
    if (element.isConnected || !parent || !width) return;
    const ghost = ghostOf(element);
    ghost.setAttribute("data-state", "closing");
    Object.assign(ghost.style, {
      position: "fixed",
      margin: "0",
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
      height: `${height}px`,
      maxHeight: "none",
    });
    parent.append(ghost);
    [ghost, ...ghost.querySelectorAll("*")].forEach((item, index) => {
      if (scrolls[index]) item.scrollTop = scrolls[index];
    });
    void Promise.allSettled(
      ghost.getAnimations().map((animation) => animation.finished),
    ).then(() => ghost.remove());
  });
}

export function clearGhosts() {
  for (const ghost of document.querySelectorAll("[data-ghost]")) ghost.remove();
}

let quietUntil = 0;
/** The change about to be drawn was already seen moving (the finger brought the page in). */
export const alreadyMoved = () => {
  quietUntil = performance.now() + motion.durations.move;
};
export const mayMove = () => performance.now() >= quietUntil;

let revealing: ReturnType<typeof setTimeout> | undefined;
/**
 * Values that were hidden fade back in. Hiding has no movement: it cancels this one, removes what
 * was still leaving with a value on it and ends a change of theme, which is a picture of the page.
 */
export function markReveal(shown: boolean) {
  const root = document.documentElement;
  clearTimeout(revealing);
  root.toggleAttribute("data-revealing", shown);
  if (shown)
    revealing = setTimeout(
      () => root.removeAttribute("data-revealing"),
      motion.durations.enter,
    );
  else {
    clearGhosts();
    theme?.skipTransition();
  }
}

let theme: ViewTransition | null = null;
/** Changes the colors of the whole page at once, one picture fading into the other. */
export function crossfade(change: () => void) {
  if (!motionAllowed() || !document.startViewTransition) return change();
  const transition = document.startViewTransition(change);
  theme = transition;
  const done = () => {
    if (theme === transition) theme = null;
  };
  // Skipped by another change or by a hidden tab: the change itself was made all the same.
  transition.ready.catch(() => undefined);
  transition.finished.then(done, done);
}
