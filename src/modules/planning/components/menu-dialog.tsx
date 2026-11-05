"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { DialogSurface } from "@/components/ui/form-dialog";
import { FormDialogContext } from "@/components/ui/form-dialog-context";

/** The FormDialog surface, opened from a menu item instead of its own trigger button. */
export function MenuDialog({
  title,
  description,
  size = "md",
  fallbackFocus,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  size?: "md" | "lg";
  /** Where focus goes on close, because the menu item that opened it no longer exists. */
  fallbackFocus: { current: HTMLElement | null };
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (!pendingRef.current) setClosing(true);
  };
  return (
    <DialogSurface
      id={id}
      open={!closing}
      onExited={onClose}
      title={title}
      description={description}
      size={size}
      pending={pending}
      onClose={close}
      fallbackFocus={fallbackFocus}
    >
      {(container) => (
        <FormDialogContext
          value={{
            container,
            pending,
            preserveRoute: true,
            close,
            setPending: (value) => {
              pendingRef.current = value;
              setPending(value);
            },
            complete: () => setClosing(true),
          }}
        >
          {children}
        </FormDialogContext>
      )}
    </DialogSurface>
  );
}
