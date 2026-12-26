import type { ReactNode } from "react";
import { publicEdges } from "@/components/layout/public-edges";
import { cn } from "@/lib/utils";

/** Beside the line that goes down the page. A phone's pictures take the whole width, over the line. */
export const besideTrail = "max-lg:pl-9";

/**
 * A stretch of the line that goes down the page, in the app's own drawing: solid for what happened,
 * dotted from today on. `mark` is what stands on it, level with the title.
 */
export function Stop({
  id,
  labelledBy,
  line,
  mark,
  className,
  bodyClassName,
  children,
}: {
  id?: string;
  labelledBy: string;
  line: "done" | "plan" | "end";
  mark?: "done" | "today" | "plan" | "goal";
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={className}>
      <div className={cn(publicEdges, "relative")}>
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-5 forced-color-adjust-none"
        >
          <span
            className={cn(
              "absolute left-[9px] w-0.5",
              line === "done" ? "bg-trail" : "trail-dotted-y",
              // From one stretch to the next the line changes at the mark, not at the edge of the colour.
              line === "end" ? "top-0 h-[7.5rem] lg:h-[9.5rem]" : "inset-y-0",
            )}
          />
          {mark === "today" && (
            <span className="absolute left-[9px] top-0 h-[7.5rem] w-0.5 bg-trail lg:h-[9.5rem]" />
          )}
          {mark && (
            <span
              data-mark={mark}
              className={cn(
                "absolute top-[7.5rem] left-0 size-5 -translate-y-1/2 rounded-full lg:top-[9.5rem]",
                {
                  done: "scale-75 bg-trail",
                  today: "bg-today",
                  plan: "scale-75 border-[3.5px] border-trail bg-background",
                  goal: "border-4 border-today bg-card",
                }[mark],
              )}
            />
          )}
        </div>
        <div
          className={cn(
            "relative pt-[6.5rem] pb-18 lg:pt-32 lg:pb-20 lg:pl-20",
            bodyClassName,
          )}
        >
          {children}
        </div>
      </div>
    </section>
  );
}
