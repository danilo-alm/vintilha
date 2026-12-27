import type { ReactNode } from "react";

export interface Option {
  value: string;
  label: string;
  note?: string;
  /** Logo or icon before the name. */
  mark?: ReactNode;
}
export interface Choice {
  title: string;
  value: string | null;
  options: readonly Option[];
  onChange: (value: string) => void;
}

/** What the sheet `/sheet/options` shows. Routes only carry text, and this has marks and a function. */
let offered: Choice | null = null;
export const offerOptions = (choice: Choice) => {
  offered = choice;
};
export const offeredOptions = () => offered;
