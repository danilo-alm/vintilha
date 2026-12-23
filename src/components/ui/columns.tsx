import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Each card goes under the shorter column so far; on a tie, the left one. */
export function columnSides(sizes: readonly number[]) {
  const height = { left: 0, right: 0 };
  return sizes.map((size) => {
    const side = height.right < height.left ? "right" : "left";
    height[side] += size;
    return side;
  });
}

/**
 * Cards of unlike heights in two independent columns from `lg` on: each one starts right under the
 * one above it, with no row to wait for. They float, so a card never starts above the one before
 * it in the code: reading, focus and the phone keep one order. A card alone takes the whole width.
 */
export function Columns({
  children,
  sizes,
}: {
  children: ReactNode;
  /** How tall each card is beside the others, such as its number of rows. All alike when absent. */
  sizes?: readonly number[];
}) {
  const items = Children.toArray(children);
  const sides = columnSides(items.map((_, index) => sizes?.[index] ?? 1));
  const alone = items.length === 1;
  return (
    // The outer box keeps the last cards' own margins from reaching what comes next.
    <div data-columns="" className="flow-root">
      <div className="space-y-3 lg:-mb-3 lg:flow-root lg:space-y-0">
        {items.map((item, index) => (
          <div
            key={index}
            className={cn(
              "min-w-0 lg:mb-3",
              !alone && "lg:w-[calc(50%-0.375rem)]",
              !alone &&
                (sides[index] === "left"
                  ? "lg:float-left lg:clear-left"
                  : "lg:float-right lg:clear-right"),
            )}
          >
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}
