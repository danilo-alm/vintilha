"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PencilLine, Plus, X } from "lucide-react";
import { useExitAnimation } from "@/lib/use-exit-animation";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { HelpPopover } from "./help-popover";
import { FormDialogContext, useFormDialog } from "./form-dialog-context";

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
  size = "md",
  defaultOpen = false,
  closeHref,
}: {
  title: string;
  triggerLabel: string;
  /** Visible on a phone in place of `triggerLabel`, which stays the accessible name. */
  triggerShort?: string;
  description?: string;
  children: ReactNode;
  triggerVariant?: "default" | "outline" | "ghost" | "soft";
  triggerIcon?: "plus" | "pencil" | "none";
  triggerSize?: "sm" | "default";
  size?: "md" | "lg";
  defaultOpen?: boolean;
  closeHref?: string;
}) {
  const router = useRouter();
  const ready = useHydrated();
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [rendered, setRendered] = useState(defaultOpen);
  if (open && !rendered) setRendered(true);
  const [pending, setPending] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(false);
  const setBusy = useCallback((value: boolean) => {
    pendingRef.current = value;
    setPending(value);
  }, []);
  const close = useCallback(() => {
    if (pendingRef.current) return;
    setOpen(false);
    if (closeHref) router.push(closeHref, { scroll: false });
  }, [closeHref, router]);
  const complete = useCallback((message?: string) => {
    setOpen(false);
    if (message) notify(message);
  }, []);
  const Icon = triggerIcon === "pencil" ? PencilLine : Plus;

  return (
    <div
      className="inline-flex min-w-0 max-w-full"
      data-keep-label={triggerShort ? "" : undefined}
    >
      <Button
        ref={trigger}
        // A short label exists to be read on a phone: the header must not fold it into its icon.
        data-keep-label={triggerShort ? "" : undefined}
        variant={triggerVariant}
        size={triggerSize ?? (triggerVariant === "ghost" ? "sm" : "default")}
        className="max-w-full text-start whitespace-normal"
        disabled={!ready}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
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
      {rendered && ready && (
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
              }}
            >
              {children}
            </FormDialogContext>
          )}
        </DialogSurface>
      )}
    </div>
  );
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
  fallbackFocus: { current: HTMLElement | null };
  children: (container: HTMLDialogElement | null) => ReactNode;
}) {
  const t = useTranslations("Common");
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  useExitAnimation(dialog, !open, onExited);

  useEffect(() => {
    if (!dialog) return;
    const active = document.activeElement;
    const fallback = fallbackFocus.current;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    const initialFocus = dialog.querySelector<HTMLElement>(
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
        "modal-backdrop motion-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[calc(100dvh_-_1rem)] w-full max-w-none overflow-hidden rounded-t-2xl border border-divider bg-card p-0 text-foreground shadow-xl sm:inset-0 sm:m-auto sm:max-h-[calc(100dvh_-_3rem)] sm:rounded-2xl",
        size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg",
      )}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (open) onClose();
      }}
      onClick={(event) => {
        if (open && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[calc(100dvh_-_1rem_-_2px)] flex-col sm:max-h-[calc(100dvh_-_3rem_-_2px)]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-divider px-5 py-4">
          <div className="flex min-w-0 items-center gap-1">
            <h2
              id={`${id}-title`}
              className="min-w-0 text-base font-semibold break-words"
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
        {/* `relative` keeps absolutely positioned content (sr-only) inside this scroll area; otherwise it extends the dialog's own overflow and can scroll the header away. */}
        <div className="relative min-h-0 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
