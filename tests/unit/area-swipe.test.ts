import { describe, expect, it } from "vitest";
import {
  startsAtSystemEdge,
  swipeAxis,
  swipeNeighbour,
  swipeOffset,
  swipeTarget,
} from "@/lib/area-swipe";

const middle = { index: 2, count: 5, width: 390 };
const first = { ...middle, index: 0 };
const last = { ...middle, index: 4 };

describe("which way the finger goes", () => {
  it.each([
    [5, 0, null],
    [-20, 4, "horizontal"],
    [20, 13, "horizontal"],
    [20, 14, "vertical"],
    [15, 15, "vertical"],
    [2, -30, "vertical"],
  ])("reads (%i, %i) as %s", (dx, dy, axis) => {
    expect(swipeAxis(dx, dy)).toBe(axis);
  });
  it("leaves the sides of the screen to the system", () => {
    expect(startsAtSystemEdge(23, 390)).toBe(true);
    expect(startsAtSystemEdge(24, 390)).toBe(false);
    expect(startsAtSystemEdge(366, 390)).toBe(false);
    expect(startsAtSystemEdge(367, 390)).toBe(true);
  });
});

describe("the neighbour", () => {
  it("is the next one to the left and the previous one to the right, without going around", () => {
    expect(swipeNeighbour(-1, middle)).toBe(3);
    expect(swipeNeighbour(1, middle)).toBe(1);
    expect(swipeNeighbour(0, middle)).toBeNull();
    expect(swipeNeighbour(1, first)).toBeNull();
    expect(swipeNeighbour(-1, last)).toBeNull();
  });
  it("follows the finger, and resists where there is none", () => {
    expect(swipeOffset(-100, middle)).toBe(-100);
    expect(swipeOffset(-500, middle)).toBe(-390);
    expect(swipeOffset(100, first)).toBe(25);
    expect(swipeOffset(-100, last)).toBe(-25);
  });
});

describe("what opens when the finger leaves", () => {
  it.each([
    ["far enough", -137, 0, 3],
    ["short of it", -136, 0, null],
    ["a flick", 40, 0.4, 1],
    ["a flick too short to be meant", 31, 2, null],
    ["a flick back, from far", -300, 0.5, null],
    ["slowly back, still far", -300, 0.1, 3],
  ])("%s", (_, dx, velocity, target) => {
    expect(swipeTarget(dx, velocity, middle)).toBe(target);
  });
  it("never leaves the first to the right nor the last to the left", () => {
    expect(swipeTarget(390, 3, first)).toBeNull();
    expect(swipeTarget(-390, -3, last)).toBeNull();
  });
});
