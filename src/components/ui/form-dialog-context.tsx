"use client";

import { createContext, useContext } from "react";

/** A form that asks one thing at a time tells its dialog where it is. */
export type DialogFlow = {
  /** Steps that going back undoes before it closes the dialog. */
  depth: number;
  /** Shown in the header when the number of steps is known. */
  position?: number;
  total?: number;
  /** The step has its own way back at the foot, beside its action. */
  backInFooter?: boolean;
  back: (steps: number) => void;
};

export type FormDialogState = {
  container: HTMLDialogElement | null;
  pending: boolean;
  preserveRoute: boolean;
  close: () => void;
  setPending: (pending: boolean) => void;
  complete: (message?: string) => void;
  /** Puts the way back and the progress in the header; null when the form is gone. */
  setFlow?: (flow: DialogFlow | null) => void;
  /** Goes to another page without leaving the steps in the history of the browser. */
  leave?: (href: string) => void;
};

export const FormDialogContext = createContext<FormDialogState | null>(null);

export function useFormDialog() {
  return useContext(FormDialogContext);
}
