import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The eye of "hide" and "show". One drawing for both states, so that the stroke across it draws
 * itself when it closes and goes back the way it came when it opens (`.eye-stroke`). The mask opens
 * the same gap on both sides of the stroke, along with it.
 */
export function EyeIcon({
  crossed,
  className,
}: {
  crossed: boolean;
  className?: string;
}) {
  const gap = useId();
  const stroke = { d: "M2 2 22 22", pathLength: 1, className: "eye-stroke" };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-crossed={crossed || undefined}
      className={cn("size-4", className)}
    >
      <mask
        id={gap}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="24"
        height="24"
      >
        <path d="M0 0h24v24H0z" fill="white" stroke="none" />
        <path {...stroke} stroke="black" strokeWidth={6} />
      </mask>
      <g mask={`url(#${gap})`}>
        {/* Lucide "eye" (ISC). */}
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </g>
      <path {...stroke} />
    </svg>
  );
}
