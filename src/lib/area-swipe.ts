/**
 * The rule of sliding the page sideways between the pages of an area. Only numbers go in and out, so
 * the web and the React Native app decide the same way; who listens to the finger is each platform.
 * Distances in points, positive to the right; velocity in points per millisecond.
 */
export interface SwipePlace {
  /** Position of the open page among the pages of the area. */
  index: number;
  count: number;
  width: number;
}

/** Movement needed before deciding what the finger is doing. */
const slop = 8;
/** How much more sideways than vertical it must be: a diagonal belongs to the scroll of the page. */
const lead = 1.5;
/** Sides of the screen that the system keeps for its own back gesture. */
const systemEdge = 24;
const commitShare = 0.35;
const flickVelocity = 0.4;
const flickDistance = 32;
const resistance = 0.25;

/** null while the movement is still too short to tell. */
export function swipeAxis(dx: number, dy: number) {
  if (Math.hypot(dx, dy) < slop) return null;
  return Math.abs(dx) > Math.abs(dy) * lead ? "horizontal" : "vertical";
}

export const startsAtSystemEdge = (x: number, width: number) =>
  x < systemEdge || x > width - systemEdge;

/** The page that shows up when the finger moves this way, or null at the first and at the last. */
export function swipeNeighbour(
  dx: number,
  { index, count }: Pick<SwipePlace, "index" | "count">,
) {
  const next = dx < 0 ? index + 1 : dx > 0 ? index - 1 : index;
  return next === index || next < 0 || next >= count ? null : next;
}

/** Where the page stands for a finger at `dx`: under it, or held back when there is no neighbour. */
export function swipeOffset(dx: number, place: SwipePlace) {
  const limit = swipeNeighbour(dx, place) === null ? resistance : 1;
  return Math.max(-place.width, Math.min(place.width, dx * limit));
}

/** What opens when the finger leaves: the neighbour, by distance or by a flick, or null to go back. */
export function swipeTarget(dx: number, velocity: number, place: SwipePlace) {
  const neighbour = swipeNeighbour(dx, place);
  if (neighbour === null) return null;
  const flick = Math.abs(velocity) >= flickVelocity;
  // A flick back gives up, however far the page already is.
  if (flick && Math.sign(velocity) !== Math.sign(dx)) return null;
  return Math.abs(dx) >= place.width * commitShare ||
    (flick && Math.abs(dx) >= flickDistance)
    ? neighbour
    : null;
}
