"use client";

import { useSyncExternalStore } from "react";
import { Circle, Contrast, Monitor } from "lucide-react";

/** `system` follows `prefers-contrast`; the person's own choice wins over it. */
export const contrastChoices = ["system", "standard", "more"] as const;
export type ContrastChoice = (typeof contrastChoices)[number];

/** Keys of the `Common` messages. */
export const contrastLabels = {
  system: "contrastSystem",
  standard: "contrastStandard",
  more: "contrastMore",
} as const;

export const contrastIcons = {
  system: Monitor,
  standard: Circle,
  more: Contrast,
} as const;

/** Beside the theme, in the browser: neither is financial data nor belongs to the account. */
export const contrastKey = "vintilha-contrast";
const query = "(prefers-contrast: more)";
const changed = "vintilha:contrast";

/**
 * Sets `data-contrast` on <html>, which the tokens and styles read. Self-contained, because the
 * layout also sends its source to run before the first paint.
 */
export function applyContrast(key: string, media: string) {
  let choice: string | null = null;
  try {
    choice = localStorage.getItem(key);
  } catch {}
  const more =
    choice === "more" || (choice !== "standard" && matchMedia(media).matches);
  document.documentElement.toggleAttribute("data-contrast", more);
  if (more) document.documentElement.setAttribute("data-contrast", "more");
}

export const contrastScript = `(${applyContrast})(${JSON.stringify(contrastKey)},${JSON.stringify(query)})`;

function read(): ContrastChoice {
  try {
    const stored = localStorage.getItem(contrastKey);
    return contrastChoices.find((choice) => choice === stored) ?? "system";
  } catch {
    return "system";
  }
}

export function setContrast(choice: ContrastChoice) {
  try {
    localStorage.setItem(contrastKey, choice);
  } catch {}
  applyContrast(contrastKey, query);
  window.dispatchEvent(new Event(changed));
}

/** The system's setting, or a choice made in another tab, reaches this one without a reload. */
function subscribe(notify: () => void) {
  const update = () => {
    applyContrast(contrastKey, query);
    notify();
  };
  const media = matchMedia(query);
  media.addEventListener("change", update);
  window.addEventListener("storage", update);
  window.addEventListener(changed, notify);
  return () => {
    media.removeEventListener("change", update);
    window.removeEventListener("storage", update);
    window.removeEventListener(changed, notify);
  };
}

/** The choice, not the result: `system` until the page hydrates. */
export function useContrast() {
  return useSyncExternalStore(subscribe, read, () => "system" as const);
}
