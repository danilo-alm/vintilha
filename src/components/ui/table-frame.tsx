import type { ReactNode } from "react";
import { ScrollFade } from "./scroll-fade";

/**
 * Keyboard-scrollable region for wide tables; use with the `.data-table` class. `relative` keeps
 * absolutely positioned screen-reader text inside the scroll box instead of widening the page.
 */
export function TableFrame({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className="scroll-fade relative overflow-x-auto"
      role="region"
      tabIndex={0}
      aria-label={label}
    >
      {children}
      <ScrollFade />
    </div>
  );
}
