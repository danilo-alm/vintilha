/** Text as a search reads it: no accents, no capitals and no spaces around. */
export const plainText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
