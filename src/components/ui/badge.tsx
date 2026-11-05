import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { toneClasses, type Tone } from "./icon-tile";

/** Compact state label. Tone reinforces the text; it never replaces it. */
export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-5 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
