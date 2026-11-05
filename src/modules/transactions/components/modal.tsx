"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { DialogSurface } from "@/components/ui/form-dialog";
import { FormDialogContext } from "@/components/ui/form-dialog-context";

/** A dialog opened by the screen's own state, for flows that have no single trigger button. */
export function Modal({
  title,
  description,
  size = "md",
  onClose,
  children,
}: {
  title: string;
  description?: string;
  size?: "md" | "lg";
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const fallback = useRef<HTMLElement | null>(null);
  const busy = useRef(false);
  const [closing, setClosing] = useState(false);
  const setBusy = useCallback((value: boolean) => {
    busy.current = value;
    setPending(value);
  }, []);
  const close = useCallback(() => {
    if (!busy.current) setClosing(true);
  }, []);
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
      fallbackFocus={fallback}
    >
      {(container) => (
        <FormDialogContext
          value={{
            container,
            pending,
            preserveRoute: true,
            close,
            setPending: setBusy,
            complete: () => setClosing(true),
          }}
        >
          {children}
        </FormDialogContext>
      )}
    </DialogSurface>
  );
}
