import { expect, it } from "vitest";
import { stopStates } from "~/session/stops";

it.each([
  [
    [false, false],
    ["today", "plan", "plan"],
  ],
  [
    [true, false],
    ["done", "today", "plan"],
  ],
  [
    [true, true],
    ["done", "done", "today"],
  ],
  // What is missing comes first, even with something typed after it.
  [
    [false, true],
    ["today", "plan", "plan"],
  ],
] as const)("with %j typed, the stops are %j", (filled, states) => {
  expect(stopStates(filled)).toEqual(states);
});
