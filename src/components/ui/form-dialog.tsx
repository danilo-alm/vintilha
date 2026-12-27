"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeft, PencilLine, Plus, X } from "lucide-react";
import { trackBackSteps, type BackSteps } from "@/lib/back-steps";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { HelpPopover } from "./help-popover";
import {
  FormDialogContext,
  useFormDialog,
  type DialogFlow,
} from "./form-dialog-context";

export { useFormDialog } from "./form-dialog-context";

/**
 * Contextual forms share native focus containment, responsive sizing and dismissal. The confirmation
 * goes to the `Toaster`, so the page around the trigger does not move.
 */
export function FormDialog({
  title,
  triggerLabel,
  triggerShort,
  description,
  children,
  triggerVariant = "default",
  triggerIcon = "plus",
  triggerSize,
  fill = false,
  floating = false,
  size = "lg",
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  closeHref,
}: {
  title: string;
  /** Without it there is no button: whatever opens the dialog controls `open`. */
  triggerLabel?: string;
  /** Visible on a phone in place of `triggerLabel`, which stays the accessible name. */
  triggerShort?: string;
  description?: string;
  children: ReactNode;
  triggerVariant?: "default" | "outline" | "ghost" | "soft" | "text";
  triggerIcon?: "plus" | "pencil" | "none";
  triggerSize?: "sm" | "default";
  /** The button takes the whole width of its block. */
  fill?: boolean;
  /** The one action of a daily page: on a phone, a round button over the bottom bar. */
  floating?: boolean;
  size?: "md" | "lg";
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  closeHref?: string;
}) {
  const router = useRouter();
  const ready = useHydrated();
  const id = useId();
  const [localOpen, setLocalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? localOpen;
  const change = useRef(onOpenChange);
  useEffect(() => {
    change.current = onOpenChange;
  });
  const setOpen = useCallback((next: boolean) => {
    setLocalOpen(next);
    change.current?.(next);
  }, []);
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);
  const [pending, setPending] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // Opened from the night block, it leaves it: a dialog has the surface of the page, not of the block.
  const [night, setNight] = useState(false);
  const pendingRef = useRef(false);
  const setBusy = useCallback((value: boolean) => {
    pendingRef.current = value;
    setPending(value);
  }, []);
  const [flow, setFlow] = useState<DialogFlow | null>(null);
  const steps = useRef<BackSteps | null>(null);
  const leave = useCallback(
    (href: string, options?: { scroll: boolean }) => {
      const go = () =>
        options ? router.push(href, options) : router.push(href);
      if (steps.current) void steps.current.release().then(go);
      else go();
    },
    [router],
  );
  const close = useCallback(() => {
    if (pendingRef.current) return;
    setOpen(false);
    if (closeHref) leave(closeHref, { scroll: false });
  }, [closeHref, leave, setOpen]);
  const complete = useCallback(
    (message?: string) => {
      setOpen(false);
      if (message) notify(message);
    },
    [setOpen],
  );
  // A dialog opened by its own page (`closeHref`) leaves the first step to the page itself.
  const depth = open && flow ? flow.depth + (closeHref ? 0 : 1) : 0;
  useBackSteps(steps, depth, { flow, busy: pendingRef, close });
  const Icon = triggerIcon === "pencil" ? PencilLine : Plus;
  const surface = rendered && ready && (
    <DialogSurface
      id={id}
      open={open}
      onExited={() => setRendered(false)}
      title={title}
      description={description}
      descriptionAsHelp
      size={size}
      pending={pending}
      onClose={close}
      flow={flow}
      fallbackFocus={trigger}
    >
      {(container) => (
        <FormDialogContext
          value={{
            container,
            pending,
            preserveRoute: !defaultOpen,
            close,
            setPending: setBusy,
            complete,
            setFlow,
            leave,
          }}
        >
          {children}
        </FormDialogContext>
      )}
    </DialogSurface>
  );

  if (!triggerLabel) return surface;
  return (
    <div
      className={cn("min-w-0 max-w-full", fill ? "flex w-full" : "inline-flex")}
      data-keep-label={triggerShort ? "" : undefined}
    >
      <Button
        ref={trigger}
        // A short label exists to be read on a phone: the header must not fold it into its icon.
        data-keep-label={triggerShort ? "" : undefined}
        variant={triggerVariant}
        size={triggerSize ?? (triggerVariant === "ghost" ? "sm" : "default")}
        className={cn(
          "max-w-full text-start whitespace-normal",
          fill && "w-full text-center",
          floating && "floating-action",
        )}
        disabled={!ready}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          setNight(event.currentTarget.closest(".night") !== null);
          setOpen(true);
        }}
      >
        {triggerIcon !== "none" && <Icon aria-hidden="true" />}
        {triggerShort ? (
          <>
            <span aria-hidden="true" className="sm:hidden">
              {triggerShort}
            </span>
            <span className="max-sm:sr-only">{triggerLabel}</span>
          </>
        ) : (
          triggerLabel
        )}
      </Button>
      {night ? createPortal(surface, document.body) : surface}
    </div>
  );
}

/**
 * Gives the steps of a flow to the back gesture of the device. The tracker exists only while there
 * is a flow, and the wait before stopping lets React remount the component without losing it.
 */
export function useBackSteps(
  steps: { current: BackSteps | null },
  depth: number,
  {
    flow,
    busy,
    close,
  }: {
    flow: DialogFlow | null;
    busy: { current: boolean };
    close: () => void;
  },
) {
  const onBack = useRef<(undone: number) => boolean>(() => true);
  useEffect(() => {
    onBack.current = (undone) => {
      if (busy.current) return false;
      if (flow && flow.depth >= undone) flow.back(undone);
      else close();
      return true;
    };
  });
  const stopping = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!depth && !steps.current) return;
    steps.current ??= trackBackSteps((undone) => onBack.current(undone));
    steps.current.set(depth);
  }, [depth, steps]);
  useEffect(() => {
    clearTimeout(stopping.current);
    return () => {
      stopping.current = setTimeout(() => {
        steps.current?.stop();
        steps.current = null;
      });
    };
  }, [steps]);
}

/**
 * The dialog shell shared with ConfirmDialog. It stays mounted through its exit: with `open` false
 * it plays the closing animation and then calls `onExited`, where the owner unmounts it.
 */
export function DialogSurface({
  id,
  open,
  onExited,
  title,
  description,
  descriptionAsHelp = false,
  size,
  pending,
  onClose,
  flow,
  fallbackFocus,
  children,
}: {
  id: string;
  open: boolean;
  onExited: () => void;
  title: string;
  description?: string;
  descriptionAsHelp?: boolean;
  size: "md" | "lg";
  pending: boolean;
  onClose: () => void;
  /** With steps, the header gains the way back and the progress, and the height stays the same. */
  flow?: DialogFlow | null;
  fallbackFocus: { current: HTMLElement | null };
  children: (container: HTMLDialogElement | null) => ReactNode;
}) {
  const t = useTranslations("Common");
  const stepsT = useTranslations("Steps");
  const escaped = useRef(false);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useExitAnimation(dialog, !open, onExited);

  useEffect(() => {
    if (!dialog) return;
    const active = document.activeElement;
    const fallback = fallbackFocus.current;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    const initialFocus =
      dialog.querySelector<HTMLElement>("[data-step-focus]") ??
      dialog.querySelector<HTMLElement>(
        'input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), [role="combobox"]:not(:disabled), [data-dialog-initial-focus]',
      );
    (initialFocus ?? dialog).focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      const target =
        active instanceof HTMLElement &&
        active.isConnected &&
        active !== document.body
          ? active
          : fallback;
      target?.focus({ preventScroll: true });
    };
  }, [dialog, fallbackFocus]);

  return (
    <dialog
      ref={setDialog}
      data-state={open ? "open" : "closing"}
      aria-labelledby={`${id}-title`}
      tabIndex={-1}
      aria-describedby={
        description && !descriptionAsHelp ? `${id}-description` : undefined
      }
      className={cn(
        "modal-backdrop motion-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[calc(100dvh_-_1rem)] w-full max-w-none overflow-hidden rounded-t-2xl border border-divider bg-card p-0 text-start whitespace-normal text-foreground shadow-xl sm:inset-0 sm:m-auto sm:max-h-[calc(100dvh_-_3rem)] sm:rounded-2xl",
        size === "lg" || flow ? "sm:max-w-[41.5rem]" : "sm:max-w-lg",
        // The height is always the content's. Where the dialog floats, its top stays put, so the way
        // back and the search do not move from one step to the next.
        flow &&
          "sm:mt-[max(1.5rem,calc(50dvh_-_20.5rem))] sm:mb-auto sm:max-h-[min(41rem,calc(100dvh_-_3rem))]",
      )}
      onKeyDownCapture={(event) => {
        escaped.current = event.key === "Escape";
      }}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        // On Android the back gesture arrives here too, without the Escape key: it undoes a step.
        const back = flow && flow.depth > 0 && !escaped.current;
        escaped.current = false;
        if (!open || pending) return;
        if (back) flow.back(1);
        else onClose();
      }}
      onClose={(event) => {
        // The browser may close a dialog that asked to stay; the page has to know.
        const element = event.currentTarget;
        if (event.target !== element || !open || element.open) return;
        if (pending) element.showModal();
        else onClose();
      }}
      onClick={(event) => {
        if (open && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          "flex max-h-[calc(100dvh_-_1rem_-_2px)] flex-col sm:max-h-[calc(100dvh_-_3rem_-_2px)]",
          flow && "sm:max-h-[calc(min(41rem,100dvh_-_3rem)_-_2px)]",
        )}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 pt-2.5 pe-1.5 pb-1 ps-4 sm:pt-4 sm:pe-3.5 sm:ps-7">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {flow && flow.depth > 0 && !flow.backInFooter && (
              <Button
                size="icon"
                variant="ghost"
                className="-ms-3"
                aria-label={stepsT("back")}
                disabled={pending}
                onClick={() => flow.back(1)}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
            )}
            <h2
              id={`${id}-title`}
              className="min-w-0 text-[19px] leading-6 font-semibold break-words sm:text-xl"
            >
              {title}
            </h2>
            {description && descriptionAsHelp && (
              <HelpPopover label={title}>{description}</HelpPopover>
            )}
          </div>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("closeDialog")}
            disabled={pending}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </header>
        {flow?.position && flow.total && (
          <p className="shrink-0 px-4 text-sm leading-5 text-muted-foreground tabular-nums sm:px-7">
            {stepsT("position", {
              position: flow.position,
              total: flow.total,
            })}
          </p>
        )}
        {/* `relative` keeps absolutely positioned content (sr-only) inside this scroll area; otherwise it extends the dialog's own overflow and can scroll the header away. */}
        <div
          data-dialog-body
          className="relative min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-7 sm:pb-6.5"
        >
          {description && !descriptionAsHelp && (
            <p
              id={`${id}-description`}
              className="mb-4 text-[13px] leading-5 text-muted-foreground"
            >
              {description}
            </p>
          )}
          {children(dialog)}
        </div>
      </div>
    </dialog>
  );
}

/** Place next to a form's submit action; standalone forms do not gain a cancel button. */
export function FormDialogCancel() {
  const dialog = useFormDialog();
  const t = useTranslations("Common");
  return dialog ? (
    <Button variant="outline" onClick={dialog.close} disabled={dialog.pending}>
      {t("cancel")}
    </Button>
  ) : null;
}
