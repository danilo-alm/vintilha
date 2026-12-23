/**
 * The confirmations of the whole application, shown by the one `Toaster` of the shell. Kept outside
 * React so that a dialog can confirm and unmount, or the page change, without losing the message.
 */
export interface Confirmation {
  id: number;
  message: string;
  undo?: Undo;
}

/** The way back from what was confirmed. `run` answers whether it worked. */
export interface Undo {
  label: string;
  run: () => Promise<boolean>;
}

let current: Confirmation | null = null;
let count = 0;
const listeners = new Set<() => void>();
const publish = (next: Confirmation | null) => {
  current = next;
  for (const listener of listeners) listener();
};

/** Confirms something that already happened. Errors stay next to what caused them, never here. */
export function notify(message: string, undo?: Undo) {
  if (message) publish({ id: ++count, message, undo });
}

export const dismissConfirmation = () => {
  if (current) publish(null);
};

export const confirmations = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  get: () => current,
  /** Nothing is confirmed before the page is interactive. */
  getServer: () => null,
};
