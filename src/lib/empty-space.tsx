"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useLoadedState } from "./synced-state";

const Context = createContext(false);

/** What the server saw when the page opened: true when the space has no account yet. */
export function EmptySpaceProvider({
  value,
  children,
}: {
  value: boolean;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * Whether the movements screen will open as one empty card, so that its loading has that shape. The
 * entities already in the tab are newer than what the server said, and win.
 */
export function useNoMovementsYet() {
  const said = useContext(Context);
  const { collections } = useLoadedState();
  const accounts = collections["accounts.accounts"]?.size;
  if (accounts === 0 || collections["ledger.entries"]?.size === 0) return true;
  return accounts === undefined && said;
}
