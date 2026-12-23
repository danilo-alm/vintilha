import { describe, expect, it } from "vitest";
import { columnSides } from "@/components/ui/columns";

describe("side of each card in two independent columns", () => {
  it("puts the third card under the shorter of the first two", () => {
    expect(columnSides([6, 8, 10])).toEqual(["left", "right", "left"]);
    expect(columnSides([12, 4, 5])).toEqual(["left", "right", "right"]);
  });
  it("alternates cards of the same height, starting on the left", () => {
    expect(columnSides([1, 1, 1, 1])).toEqual([
      "left",
      "right",
      "left",
      "right",
    ]);
  });
});
