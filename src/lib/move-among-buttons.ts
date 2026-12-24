import type { KeyboardEvent } from "react";

/**
 * Arrows walk a set of buttons laid out in rows; Tab enters and leaves them at a single one. Goes
 * on the element around them.
 */
export function moveAmongButtons(event: KeyboardEvent<HTMLElement>) {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[
    event.key
  ];
  if (!step || !(event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  const from = event.target;
  const all = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
  ];
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    all[all.indexOf(from) + step]?.focus();
    return;
  }
  // Rows may be incomplete, so the neighbour above or below comes from the screen.
  const start = from.getBoundingClientRect();
  const ahead = all
    .map((button) => ({ button, box: button.getBoundingClientRect() }))
    .filter(({ box }) => (box.top - start.top) * step > 1);
  const row = (step > 0 ? ahead[0] : ahead.at(-1))?.box.top;
  ahead
    .filter(({ box }) => Math.abs(box.top - row!) < 1)
    .sort(
      (a, b) =>
        Math.abs(a.box.left - start.left) - Math.abs(b.box.left - start.left),
    )[0]
    ?.button.focus();
}
