import type { institutions } from "./catalog";

/** The name people say; the full one is written wherever there is room for it. */
export const everydayName = (institution: (typeof institutions)[number]) =>
  institution.shortName ?? institution.name;
