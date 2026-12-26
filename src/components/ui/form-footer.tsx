"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useFormDialog } from "./form-dialog-context";

/** The actions that end a form: always in reach at the foot of its dialog, or after it on a page. */
export function FormFooter({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const dialog = useFormDialog();
  return (
    <div
      className={cn(
        "action-row flex flex-wrap items-center justify-end gap-2",
        dialog
          ? "sticky -bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-10 -mx-4 mt-5 -mb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-divider bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:-bottom-6.5 sm:-mb-6.5 sm:px-7 sm:py-4"
          : "mt-5",
        className,
      )}
    >
      {children}
    </div>
  );
}
