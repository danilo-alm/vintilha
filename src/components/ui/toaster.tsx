"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useTranslations } from "next-intl";
import { Check, X } from "lucide-react";
import { motion } from "@/design/tokens";
import { play } from "@/lib/motion";
import {
  confirmations,
  dismissConfirmation,
  notify,
  type Confirmation,
  type Undo,
} from "@/lib/notify";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { cn } from "@/lib/utils";

const visibleFor = 6000;

const frame = ({ undo }: Confirmation) =>
  cn(
    "night col-start-1 row-start-1 flex max-w-sm min-w-0 items-center gap-2 rounded-xl border border-divider bg-card ps-3.5 pe-1 shadow-lg shadow-black/20",
    !undo && "max-sm:max-w-[calc(100%-7.5rem)]",
  );
const text = "min-w-0 py-2.5 text-[13px] leading-5 font-medium";
const undoButton =
  "min-h-11 shrink-0 rounded-control px-2 text-[13px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const closeButton =
  "flex size-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** The confirmation that is no longer there, only to be seen going. Nobody can reach it. */
function Leaving({
  shown,
  onLeft,
}: {
  shown: Confirmation;
  onLeft: () => void;
}) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useExitAnimation(element, element !== null, onLeft);
  return (
    <div
      ref={setElement}
      inert
      aria-hidden="true"
      data-state="closing"
      className={cn(frame(shown), "motion-toast")}
    >
      <Check className="size-4 shrink-0 text-success" />
      <p className={text}>{shown.message}</p>
      {shown.undo && (
        <span className={cn(undoButton, "py-3")}>{shown.undo.label}</span>
      )}
      <span className={closeButton}>
        <X className="size-4" />
      </span>
    </div>
  );
}

/**
 * Where every confirmation appears: over the page, so that nothing moves, above the bottom bar and
 * away from the column of values, which is always at the end of a row. On narrow screens it stays at
 * the start and lets the values be read; on wide ones, in the middle, where rows are blank.
 * The live region is always present, because one that is born with its text is not announced. It
 * waits while the pointer or the focus is on it. It rises from below and goes back there; when
 * another takes its place, one goes while the other comes.
 */
export function Toaster() {
  const t = useTranslations("Shared");
  const shown = useSyncExternalStore(
    confirmations.subscribe,
    confirmations.get,
    confirmations.getServer,
  );
  const [held, setHeld] = useState(false);
  const [last, setLast] = useState(shown);
  const [leaving, setLeaving] = useState<Confirmation | null>(null);
  if (last !== shown) {
    setLast(shown);
    setLeaving(last);
    // What was under the pointer or the focus is gone, and neither always says so.
    if (!shown) setHeld(false);
  }
  const card = useRef<HTMLDivElement>(null);
  /** Where the focus was before it came here, to give it back. */
  const origin = useRef<HTMLElement | null>(null);
  const id = shown?.id;
  useLayoutEffect(() => {
    if (id !== undefined && card.current)
      play(
        card.current,
        [
          {
            opacity: 0,
            transform: `translateY(${motion.distances.enter}px) scale(0.96)`,
          },
          { opacity: 1, transform: "none" },
        ],
        "enter",
        "enter",
      );
  }, [id]);
  const close = () => {
    if (card.current?.contains(document.activeElement)) {
      const back = origin.current?.isConnected
        ? origin.current
        : document.getElementById("main");
      back?.focus({ preventScroll: true });
    }
    origin.current = null;
    dismissConfirmation();
  };
  const undo = async ({ run }: Undo) => {
    close();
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
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-bar)+0.75rem)] z-[70] grid items-end justify-items-start px-4 lg:bottom-6 lg:left-[232px] lg:justify-items-center lg:px-6 print:hidden"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(event) => {
        const from = event.relatedTarget;
        if (from instanceof HTMLElement && !event.currentTarget.contains(from))
          origin.current = from;
        setHeld(true);
      }}
      onBlur={() => setHeld(false)}
    >
      <div
        ref={card}
        className={shown ? cn(frame(shown), "pointer-events-auto") : "sr-only"}
      >
        {shown && (
          <Check aria-hidden="true" className="size-4 shrink-0 text-success" />
        )}
        <p role="status" className={text}>
          {shown && <span key={shown.id}>{shown.message}</span>}
        </p>
        {shown?.undo && (
          <button
            type="button"
            onClick={() => undo(shown.undo!)}
            className={undoButton}
          >
            {shown.undo.label}
          </button>
        )}
        {shown && (
          <button
            type="button"
            aria-label={t("confirmationClose")}
            onClick={close}
            className={closeButton}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {leaving && (
        <Leaving
          key={leaving.id}
          shown={leaving}
          onLeft={() => setLeaving(null)}
        />
      )}
    </div>
  );
}
