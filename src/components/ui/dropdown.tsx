"use client";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

/**
 * Accessible menu button: aria-expanded trigger, role="menu" panel, roving focus with the arrow
 * keys, Escape/Tab/outside click to close, and focus returned to the trigger.
 */
export function Dropdown({
  label,
  trigger,
  children,
  triggerClassName,
  panelClassName,
  align = "end",
  disabled,
  id: triggerId,
  panelRole = "menu",
  onOpenChange,
}: {
  /** Accessible name of the trigger and of the menu. */
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  triggerClassName?: string;
  panelClassName?: string;
  align?: "start" | "end";
  disabled?: boolean;
  /** Trigger id, for an external `<label htmlFor>`. */
  id?: string;
  /** "dialog" when the panel also holds non-menu controls; it then renders its own role="menu". */
  panelRole?: "menu" | "dialog";
  onOpenChange?: (open: boolean) => void;
}) {
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  if (open && !rendered) setRendered(true);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [panelElement, setPanelElement] = useState<HTMLDivElement | null>(null);
  const attachPanel = useCallback((element: HTMLDivElement | null) => {
    panel.current = element;
    setPanelElement(element);
  }, []);
  useExitAnimation(panelElement, rendered && !open, () => setRendered(false));
  const id = useId();
  const wasOpen = useRef(false);
  const close = useCallback(() => setOpen(false), []);
  const notify = useRef(onOpenChange);
  useEffect(() => {
    notify.current = onOpenChange;
  });
  useEffect(() => {
    if (wasOpen.current !== open) notify.current?.(open);
  }, [open]);
  // When the menu folds away with focus inside it or on the page body, hand it to the trigger now:
  // the panel stays mounted for its exit, and focus must not linger on an item that is leaving.
  useEffect(() => {
    if (
      !open &&
      wasOpen.current &&
      (document.activeElement === document.body ||
        panel.current?.contains(document.activeElement))
    )
      button.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const items = () =>
    Array.from(
      panel.current?.querySelectorAll<HTMLElement>(
        '[role^="menuitem"]:not([disabled])',
      ) ?? [],
    );
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    // Focus an explicit target when there is one, then the checked item, otherwise the first.
    const list = items();
    (
      panel.current?.querySelector<HTMLElement>(
        "[data-dropdown-initial-focus]",
      ) ??
      list.find((item) => item.getAttribute("aria-checked") === "true") ??
      list[0]
    )?.focus();
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);
  const onKeyDown = (event: KeyboardEvent) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (next: number) => {
      event.preventDefault();
      list[(next + list.length) % list.length]?.focus();
    };
    if (event.key === "ArrowDown") move(index + 1);
    else if (event.key === "ArrowUp") move(Math.max(index, 0) - 1);
    else if (event.key === "Home") move(0);
    else if (event.key === "End") move(list.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") close();
  };
  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        id={triggerId ?? `${id}-trigger`}
        aria-haspopup={panelRole}
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={label}
        title={label}
        disabled={!ready || disabled}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={cn(
          "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors pointer-fine:min-h-9 pointer-fine:min-w-9 hover:bg-subtle hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60",
          open && "bg-subtle text-foreground",
          triggerClassName,
        )}
      >
        {trigger}
      </button>
      {rendered && (
        <div
          ref={attachPanel}
          id={`${id}-menu`}
          data-state={open ? "open" : "closing"}
          role={panelRole}
          aria-label={label}
          aria-labelledby={undefined}
          onKeyDown={onKeyDown}
          className={cn(
            "motion-panel absolute z-50 mt-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-lg border border-divider bg-card p-1 shadow-lg shadow-black/10",
            align === "end" ? "end-0" : "start-0",
            panelClassName,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

const itemClass =
  "flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start text-[13px] text-foreground transition-colors pointer-fine:min-h-8 hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:opacity-60";
export function MenuItem({
  icon,
  children,
  onSelect,
  checked,
  disabled,
  danger,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onSelect: () => void;
  /** When defined the item is a radio option of a group. */
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      disabled={disabled}
      tabIndex={-1}
      onClick={onSelect}
      className={cn(itemClass, danger && "text-danger hover:text-danger")}
    >
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {checked && (
        <Check aria-hidden="true" className="size-4 shrink-0 text-primary" />
      )}
    </button>
  );
}
export function MenuLink({
  href,
  icon,
  children,
  onSelect,
}: {
  href: string;
  icon?: ReactNode;
  children: ReactNode;
  onSelect?: () => void;
}) {
  return (
    <Link
      href={href}
      role="menuitem"
      tabIndex={-1}
      onClick={onSelect}
      className={itemClass}
    >
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </Link>
  );
}
export function MenuLabel({ children }: { children: ReactNode }) {
  return (
    <p
      role="presentation"
      className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase"
    >
      {children}
    </p>
  );
}
export function MenuSeparator() {
  return <div role="separator" className="my-1 h-px bg-divider" />;
}
