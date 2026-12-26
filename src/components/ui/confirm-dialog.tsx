"use client";

import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { DialogSurface } from "./form-dialog";
import { FormDialogContext } from "./form-dialog-context";
import { Notice } from "./notice";
import { notify } from "@/lib/notify";

/**
 * Confirms a destructive or sensitive action, on the same surface as FormDialog: trapped focus,
 * focus returned on close, Esc and backdrop dismiss (except while working). Initial focus goes to
 * the first field in `children` or else to Cancel. Client Component.
 *
 * Open it with `triggerLabel` (renders its own button), or control it with `open` + `onOpenChange`.
 * When opening from a menu that unmounts, pass `returnFocusRef`.
 *
 * `onConfirm` may be async. Its outcome decides what happens:
 * - throws, or returns `false`: stays open with a generic message, or with the `error` prop;
 * - returns `{ error: "text" }`: stays open and shows that text;
 * - anything else: closes and calls `onComplete(result)`.
 * With `useMutation`: `onConfirm={async () => (await send(url, "DELETE", body)) ?? false}` and
 * `error={<MutationError error={error} />}`.
 */
export function ConfirmDialog<Result = void>({
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  variant = "default",
  onConfirm,
  onComplete,
  doneMessage,
  pending: externalPending = false,
  error: externalError,
  confirmDisabled = false,
  open: controlledOpen,
  onOpenChange,
  returnFocusRef,
  triggerLabel,
  triggerVariant = "outline",
  triggerIcon,
  triggerSize,
  triggerDisabled = false,
  triggerCompact = false,
  focusDialogOnPointer = false,
}: {
  title: string;
  description?: string;
  /** Extra content between the description and the actions, such as a replacement Select. */
  children?: ReactNode;
  confirmLabel: string;
  /** Defaults to Common.cancel. */
  cancelLabel?: string;
  variant?: "default" | "danger";
  onConfirm: () =>
    | Result
    | false
    | { error: string }
    | Promise<Result | false | { error: string }>;
  onComplete?: (result: Result) => void;
  /** Confirms the outcome in the application's toast, which survives leaving the page. */
  doneMessage?: string;
  /** Extra loading state on top of the time `onConfirm` takes. */
  pending?: boolean;
  /** Takes precedence over the built-in failure messages. */
  error?: ReactNode;
  /** While true Confirm does nothing, for example until a required choice is made. */
  confirmDisabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
  triggerLabel?: string;
  triggerVariant?:
    | "default"
    | "outline"
    | "ghost"
    | "soft"
    | "text"
    | "danger"
    | "danger-soft";
  /** Decorative: pass the element with `aria-hidden="true"`. */
  triggerIcon?: ReactNode;
  triggerSize?: "sm" | "default";
  triggerDisabled?: boolean;
  /** Only its icon on a phone, where the page has another main action. */
  triggerCompact?: boolean;
  /** Avoid a focus ring that can read as selection when a pointer opens this dialog. */
  focusDialogOnPointer?: boolean;
}) {
  const t = useTranslations("Shared");
  const common = useTranslations("Common");
  const ready = useHydrated();
  const id = useId();
  const [localOpen, setLocalOpen] = useState(false);
  const [openedByPointer, setOpenedByPointer] = useState(false);
  const [working, setWorking] = useState(false);
  const [childPending, setChildPending] = useState(false);
  const [localError, setLocalError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const lock = useRef(false);
  const open = controlledOpen ?? localOpen;
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);
  const pending = working || childPending || externalPending;

  function change(next: boolean) {
    setLocalOpen(next);
    onOpenChange?.(next);
  }
  function close() {
    if (pending) return;
    setLocalError("");
    change(false);
  }

  async function confirm() {
    if (lock.current || pending || confirmDisabled) return;
    lock.current = true;
    setWorking(true);
    setLocalError("");
    let result: Awaited<ReturnType<typeof onConfirm>>;
    try {
      result = await onConfirm();
    } catch {
      result = false;
    } finally {
      lock.current = false;
      setWorking(false);
    }
    if (result === false) {
      setLocalError(t("confirmFailed"));
    } else if (typeof result === "object" && result && "error" in result) {
      setLocalError((result as { error: string }).error);
    } else {
      change(false);
      if (doneMessage) notify(doneMessage);
      onComplete?.(result as Result);
    }
  }

  const shownError = externalError ?? localError;
  return (
    <>
      {triggerLabel && (
        <Button
          ref={trigger}
          variant={triggerVariant}
          size={triggerSize ?? "default"}
          className={cn(
            "max-w-full text-start whitespace-normal",
            triggerCompact && "page-action-compact",
          )}
          disabled={!ready || triggerDisabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={(event) => {
            setOpenedByPointer(focusDialogOnPointer && event.detail > 0);
            change(true);
          }}
        >
          {triggerIcon}
          {triggerLabel}
        </Button>
      )}
      {rendered && ready && (
        <DialogSurface
          id={id}
          open={open}
          onExited={() => setRendered(false)}
          title={title}
          description={description}
          size="md"
          pending={pending}
          onClose={close}
          fallbackFocus={returnFocusRef ?? trigger}
        >
          {(container) => (
            <FormDialogContext
              value={{
                container,
                pending,
                preserveRoute: true,
                close,
                setPending: setChildPending,
                complete: () => change(false),
              }}
            >
              <div className="flex flex-col gap-4">
                {children}
                {typeof shownError === "string"
                  ? shownError && (
                      <Notice tone="danger" role="alert">
                        {shownError}
                      </Notice>
                    )
                  : shownError}
                <p role="status" className="sr-only">
                  {pending ? t("confirmWorking") : ""}
                </p>
                <div className="action-row flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    data-dialog-initial-focus={
                      openedByPointer ? undefined : true
                    }
                    aria-disabled={pending}
                    className={cn(
                      "max-w-full whitespace-normal",
                      pending && "cursor-not-allowed opacity-60",
                    )}
                    onClick={close}
                  >
                    {cancelLabel ?? common("cancel")}
                  </Button>
                  <Button
                    variant={variant === "danger" ? "danger" : "default"}
                    aria-disabled={pending || confirmDisabled}
                    aria-busy={pending}
                    className={cn(
                      "max-w-full whitespace-normal",
                      (pending || confirmDisabled) &&
                        "cursor-not-allowed opacity-60",
                    )}
                    onClick={confirm}
                  >
                    {pending && (
                      <Loader2
                        aria-hidden="true"
                        className="animate-spin motion-reduce:animate-none"
                      />
                    )}
                    {confirmLabel}
                  </Button>
                </div>
              </div>
            </FormDialogContext>
          )}
        </DialogSurface>
      )}
    </>
  );
}
