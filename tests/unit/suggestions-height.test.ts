import { describe, expect, it } from "vitest";
import { suggestionsHeight } from "@/components/ui/floating-panel";

const options = Array.from({ length: 8 }, (_, index) => ({
  top: 4 + index * 50,
  height: 50,
}));
const height = (over: Partial<Parameters<typeof suggestionsHeight>[0]> = {}) =>
  suggestionsHeight({
    natural: 408,
    limit: 224,
    top: 400,
    edge: null,
    options,
    ...over,
  });

describe("height of a list of suggestions", () => {
  it("keeps a short list whole", () => {
    expect(height({ natural: 104 })).toBe(104);
  });
  it("ends a long one in the middle of an option", () => {
    // 4 options above, and half of the fourth: 4 + 3 * 50 + 25.
    expect(height()).toBe(179);
  });
  it("stays inside an edge it would barely cross", () => {
    // It would end at 624: 5 px over the edge.
    const tall = height({ edge: 619 });
    expect(400 + tall).toBeLessThanOrEqual(619 - 12);
    expect((tall - 4) % 50).toBe(25);
    // A whole list that only touches the edge scrolls too, instead of being cut by it.
    expect(400 + height({ natural: 204, edge: 600 })).toBeLessThanOrEqual(588);
  });
  it("passes an edge it clearly leaves behind", () => {
    expect(height({ edge: 480 })).toBe(179);
  });
});
