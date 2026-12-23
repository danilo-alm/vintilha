import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import * as icons from "@/components/icons";

const family = Object.entries(icons);

it.each(family)(
  "%s is decorative, takes its size from the class and its color from the text",
  (_, Icon) => {
    const { container } = render(<Icon className="size-4" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("size-4");
    expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
    expect(svg.childElementCount).toBeGreaterThan(0);
    expect(svg.outerHTML).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/iu);
  },
);

it("draws no two icons alike", () => {
  const drawings = family.map(
    ([, Icon]) => render(<Icon />).container.innerHTML,
  );
  expect(new Set(drawings).size).toBe(family.length);
});
