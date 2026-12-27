"use client";
import { useSyncExternalStore } from "react";

/** The same edge as `max-sm:` in the styles. */
const phone = "not all and (min-width: 40rem)";
const media = () => window.matchMedia?.(phone);

function subscribe(notify: () => void) {
  const query = media();
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}

/**
 * Whether the screen is as narrow as a phone. Only for a page that says less, or in another order,
 * there: what is just smaller or hidden belongs to `max-sm:`.
 */
export const usePhone = () =>
  useSyncExternalStore(
    subscribe,
    () => media()?.matches ?? false,
    () => false,
  );
