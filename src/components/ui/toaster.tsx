"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import {
  confirmations,
  dismissConfirmation,
  notify,
  type Undo,
} from "@/lib/notify";
import { cn } from "@/lib/utils";

const visibleFor = 6000;

/**
 * Where every confirmation appears: over the page, so that nothing moves, above the bottom bar and
 * away from the column of values, which is always at the end of a row. On narrow screens it stays at
 * the start and lets the values be read; on wide ones, in the middle, where rows are blank.
 * The live region is always present, because one that is born with its text is not announced. It
 * waits while the pointer or the focus is on it.
 */
export function Toaster() {
  const t = useTranslations("Shared");
  const shown = useSyncExternalStore(
    confirmations.subscribe,
    confirmations.get,
    confirmations.getServer,
  );
  const [held, setHeld] = useState(false);
  const undo = async ({ run }: Undo) => {
    dismissConfirmation();
    setHeld(false);
    if (!(await run())) notify(t("undoFailed"));
  };
  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(dismissConfirmation, visibleFor);
    return () => clearTimeout(timer);
  }, [shown, held]);
  return (
    <div
      data-toaster=""
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-bar)+0.75rem)] z-[70] flex px-4 lg:bottom-6 lg:left-[232px] lg:justify-center lg:px-6 print:hidden"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div
        className={
          shown
            ? cn(
                "night motion-fade pointer-events-auto flex max-w-sm min-w-0 items-center gap-2 rounded-xl border border-divider bg-card ps-3.5 pe-1 shadow-lg shadow-black/20",
                !shown.undo && "max-sm:max-w-[calc(100%-6.5rem)]",
              )
            : "sr-only"
        }
      >
        {shown && (
          <Check aria-hidden="true" className="size-4 shrink-0 text-success" />
        )}
        <p
          role="status"
          className="min-w-0 py-2.5 text-[13px] leading-5 font-medium"
        >
          {shown && <span key={shown.id}>{shown.message}</span>}
        </p>
        {shown?.undo && (
          <button
            type="button"
            onClick={() => undo(shown.undo!)}
            className="min-h-11 shrink-0 rounded-control px-2 text-[13px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {shown.undo.label}
          </button>
        )}
        {shown && (
          <button
            type="button"
            aria-label={t("confirmationClose")}
            onClick={dismissConfirmation}
            className="flex size-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
