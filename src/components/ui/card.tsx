// Adapted from shadcn/ui (MIT). See THIRD_PARTY_NOTICES.md.
import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A group inside a card: the color of the page instead of one more card, so no edge is needed.
 * Same outline token as the card, visible only with more contrast.
 */
export const inset = "rounded-lg border border-outline bg-background";

/** Stands out by its surface alone. The edge has a color only with more contrast (D-61). */
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "rounded-xl border border-outline bg-card text-card-foreground",
        className,
      )}
      {...props}
    />
  );
}
function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("px-4 pt-4", className)}
      {...props}
    />
  );
}
function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="card-content" className={cn("p-4", className)} {...props} />
  );
}
export { Card, CardHeader, CardContent };
