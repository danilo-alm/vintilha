"use client";

import { createContext, useContext } from "react";

export type FormDialogState = {
  container: HTMLDialogElement | null;
  pending: boolean;
  preserveRoute: boolean;
  close: () => void;
  setPending: (pending: boolean) => void;
  complete: (message?: string) => void;
};

export const FormDialogContext = createContext<FormDialogState | null>(null);

export function useFormDialog() {
  return useContext(FormDialogContext);
}
