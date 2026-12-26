import type { LabelIconKey } from "./label-icon";

export const starterLocales = ["pt-BR", "en"] as const;
export type StarterLocale = (typeof starterLocales)[number];

/** A usable set for someone starting out. Once created they are ordinary categories. */
const starter: readonly (Record<StarterLocale, string> & {
  icon: LabelIconKey;
  /** Names money that comes in. */
  income?: true;
})[] = [
  { "pt-BR": "Mercado", en: "Groceries", icon: "groceries" },
  {
    "pt-BR": "Restaurantes e delivery",
    en: "Restaurants and delivery",
    icon: "food",
  },
  { "pt-BR": "Moradia", en: "Housing", icon: "home" },
  { "pt-BR": "Contas da casa", en: "Utilities", icon: "utilities" },
  { "pt-BR": "Transporte", en: "Transport", icon: "transport" },
  { "pt-BR": "Saúde", en: "Health", icon: "health" },
  { "pt-BR": "Educação", en: "Education", icon: "education" },
  { "pt-BR": "Lazer", en: "Leisure", icon: "leisure" },
  { "pt-BR": "Assinaturas", en: "Subscriptions", icon: "services" },
  { "pt-BR": "Roupas e compras", en: "Clothes and shopping", icon: "clothing" },
  { "pt-BR": "Viagens", en: "Travel", icon: "travel" },
  { "pt-BR": "Impostos e tarifas", en: "Taxes and fees", icon: "finance" },
  { "pt-BR": "Salário", en: "Salary", icon: "work", income: true },
  {
    "pt-BR": "Outras receitas",
    en: "Other income",
    icon: "extras",
    income: true,
  },
];
export const starterLabels = (locale: StarterLocale) =>
  starter.map((item) => ({ name: item[locale], icon: item.icon }));
export const starterCount = starter.length;
/** The icons that tell a category of money that comes in from the ones of spending. */
export const incomeLabelIcons: ReadonlySet<string> = new Set(
  starter.filter(({ income }) => income).map(({ icon }) => icon),
);
