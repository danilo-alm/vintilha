import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// `rounded-control` is ours (`radii` in the tokens): without this, a class cannot replace it.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ["control"] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
