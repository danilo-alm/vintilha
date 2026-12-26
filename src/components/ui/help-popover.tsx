"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CircleHelp, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/use-hydrated";

/** Optional explanations open in the top layer, without changing the surrounding layout. */
export function HelpPopover({
  label,
  children,
  className,
}: {
  label?: string;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations("Help");
  const id = useId();
  const ready = useHydrated();
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const title = label ? t("openFor", { label }) : t("open");

  function position() {
    const anchor = trigger.current;
    const popup = content.current;
    if (!anchor || !popup) return;
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft ?? 0) + 12;
    const topEdge = (viewport?.offsetTop ?? 0) + 12;
    const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 24;
    const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 24;
    const rect = anchor.getBoundingClientRect();
    const box = popup.getBoundingClientRect();
    const below = rect.bottom + 6;
    const top =
      below + box.height <= bottomEdge ? below : rect.top - box.height - 6;
    popup.style.left = `${Math.max(leftEdge, Math.min(rect.left, rightEdge - box.width))}px`;
    popup.style.top = `${Math.max(topEdge, Math.min(top, bottomEdge - box.height))}px`;
  }

  function close(restoreFocus = false) {
    content.current?.hidePopover();
    setOpen(false);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      // Native light-dismiss can precede React's asynchronous toggle event.
      // Only consume Escape while this popup is actually in the top layer.
      if (event.key !== "Escape" || !content.current?.matches(":popover-open"))
        return;
      event.preventDefault();
      event.stopPropagation();
      content.current?.hidePopover();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    };
    const viewport = window.visualViewport;
    window.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    viewport?.addEventListener("resize", position);
    viewport?.addEventListener("scroll", position);
    const observer = new ResizeObserver(position);
    if (content.current) observer.observe(content.current);
    return () => {
      window.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      viewport?.removeEventListener("resize", position);
      viewport?.removeEventListener("scroll", position);
      observer.disconnect();
    };
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        disabled={!ready}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        className={cn(
          // The finger keeps its 44 px; the blank around the icon neither pushes it away from its
          // label nor makes the line of that label taller than the one beside it.
          "-my-2.5 -ms-2.5 -me-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-current opacity-75 transition-colors hover:bg-current/10 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current pointer-fine:m-0 pointer-fine:size-6",
          className,
        )}
      >
        <CircleHelp aria-hidden="true" className="size-4" />
      </button>
      <span
        ref={content}
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        tabIndex={-1}
        onToggle={(event) => {
          const shown = event.newState === "open";
          setOpen(shown);
          if (shown) {
            position();
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        className="motion-popover fixed inset-auto m-0 w-80 max-w-[calc(100vw-1.5rem)] overflow-auto overscroll-contain rounded-xl border border-divider bg-card p-3 text-start text-[13px] leading-5 font-normal text-foreground shadow-lg"
        style={{ maxHeight: "calc(100dvh - 1.5rem)" }}
      >
        <span className="mb-1 flex items-center justify-between gap-2">
          <span
            id={`${id}-title`}
            className="min-w-0 font-semibold break-words"
          >
            {title}
          </span>
          <button
            type="button"
            aria-label={t("close")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-subtle hover:text-foreground pointer-fine:size-7"
            onClick={() => close(true)}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </span>
        <span
          id={`${id}-body`}
          className="block break-words text-muted-foreground"
        >
          {children}
        </span>
      </span>
    </>
  );
}
