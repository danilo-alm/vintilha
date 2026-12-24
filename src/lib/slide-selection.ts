import { play, motionAllowed } from "./motion";

/** The parts of a look that show which item is selected. */
const look = [
  "background-color",
  "background-image",
  "background-size",
  "background-position",
  "background-repeat",
  "box-shadow",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-radius",
] as const;
const blank = {
  "background-color": "transparent",
  "background-image": "none",
  "box-shadow": "none",
  "border-top-color": "transparent",
  "border-right-color": "transparent",
  "border-bottom-color": "transparent",
  "border-left-color": "transparent",
} as const;

interface Place {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Where the selection was in a set that left with its page, for the same set in the next one. */
const remembered = new Map<string, { item: string; at: number }>();
const memory = 3000;

const nameOf = (item: Element) =>
  item.getAttribute("href") ?? item.querySelector("input")?.value ?? item.id;

/**
 * Makes the selection of a set of options slide from one to the next. At rest each option draws its
 * own selected look, so nothing depends on this: only while it moves, a piece with that same look
 * travels behind the options and the selected one stays bare.
 *
 * It follows what the markup says (`aria-current`, `aria-selected`, a checked radio), whoever
 * changes it: a tap, the keyboard, the back button. A link that was pressed and whose page is still
 * coming (`data-asked`, from `LinkAsked`) already takes the selection, and gives it back if the page
 * does not come. The container has to be positioned and isolated (`relative isolate`).
 */
export function slideSelection(container: HTMLElement, name?: string) {
  let at: HTMLElement | null = null;
  let piece: HTMLElement | null = null;
  let moving: Animation | null = null;
  let frame = 0;
  const bare = new Set<HTMLElement>();

  const asked = () =>
    container
      .querySelector("[data-asked]")
      ?.closest<HTMLElement>("a, button") ?? null;
  const current = () =>
    container.querySelector<HTMLElement>(
      "[aria-current=page], [aria-selected=true]",
    ) ??
    container
      .querySelector("input[type=radio]:checked")
      ?.closest<HTMLElement>("label") ??
    null;

  const placeOf = (element: Element): Place => {
    const box = element.getBoundingClientRect();
    const frame = container.getBoundingClientRect();
    return {
      x: box.left - frame.left - container.clientLeft + container.scrollLeft,
      y: box.top - frame.top - container.clientTop + container.scrollTop,
      width: box.width,
      height: box.height,
    };
  };
  const dress = (item: HTMLElement) => {
    if (!bare.delete(item)) return;
    for (const property of Object.keys(blank))
      item.style.removeProperty(property);
    // Read once without a transition, or the look would fade in under the piece that brought it.
    void getComputedStyle(item).backgroundColor;
    item.style.removeProperty("transition-property");
  };
  /** Only the selected one is bare. Its text still changes color; the rest is up to the piece. */
  const undress = (selected: HTMLElement) => {
    selected.style.setProperty("transition-property", "color");
    for (const item of [...bare]) if (item !== selected) dress(item);
    bare.add(selected);
    for (const [property, value] of Object.entries(blank))
      selected.style.setProperty(property, value);
  };
  const rest = () => {
    moving?.cancel();
    moving = null;
    for (const item of [...bare]) dress(item);
    piece?.remove();
    piece = null;
  };

  const update = () => {
    const selected = current();
    const target = asked() ?? selected;
    const before = at;
    at = target;
    if (!selected || !target || !motionAllowed()) return rest();
    if (target === before) {
      if (!piece) return;
      undress(selected);
      if (!moving && target === selected) rest();
      return;
    }
    // Before anything is measured, so that neither look fades while the piece carries it.
    if (before) {
      bare.add(before);
      before.style.setProperty("transition-property", "color");
    }
    selected.style.setProperty("transition-property", "color");
    const from =
      piece?.isConnected === true
        ? placeOf(piece)
        : before?.isConnected
          ? placeOf(before)
          : null;
    const to = placeOf(target);
    if (!from?.width || !to.width) return rest();
    if (!piece) {
      piece = document.createElement(
        container.tagName === "UL" ? "li" : "span",
      );
      piece.setAttribute("aria-hidden", "true");
      piece.setAttribute("data-slide", "");
      const style = getComputedStyle(selected);
      for (const property of look)
        piece.style.setProperty(property, style.getPropertyValue(property));
      container.append(piece);
    }
    undress(selected);
    moving?.cancel();
    const shape = ({ x, y, width, height }: Place) => ({
      transform: `translate(${x}px, ${y}px)`,
      width: `${width}px`,
      height: `${height}px`,
    });
    Object.assign(piece.style, shape(to));
    const slide = play(piece, [shape(from), shape(to)], "move", "move");
    moving = slide;
    if (!slide) return rest();
    slide.onfinish = () => {
      if (moving !== slide) return;
      moving = null;
      // A page that is still coming keeps the selection where it was asked for.
      if (current() === at) rest();
    };
  };
  const later = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };

  const last = name ? remembered.get(name) : undefined;
  at =
    (last &&
      performance.now() - last.at < memory &&
      [...container.querySelectorAll<HTMLElement>("a, label, [role=tab]")].find(
        (item) => nameOf(item) === last.item,
      )) ||
    current();
  update();
  const observer = new MutationObserver(update);
  observer.observe(container, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-current", "aria-selected"],
  });
  container.addEventListener("change", later);
  window.addEventListener("resize", rest);
  return () => {
    observer.disconnect();
    container.removeEventListener("change", later);
    window.removeEventListener("resize", rest);
    cancelAnimationFrame(frame);
    if (name && at)
      remembered.set(name, { item: nameOf(at), at: performance.now() });
    rest();
  };
}
