export const labelIconKeys = [
  "home",
  "food",
  "transport",
  "shopping",
  "health",
  "education",
  "utilities",
  "leisure",
  "travel",
  "work",
  "family",
  "pets",
  "services",
  "gifts",
  "clothing",
  "finance",
  "tag",
  "other",
] as const;

export type LabelIconKey = (typeof labelIconKeys)[number];
export type LabelType = "category" | "tag";

export function defaultLabelIcon(type: LabelType): LabelIconKey {
  return type === "tag" ? "tag" : "other";
}
