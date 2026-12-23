export const labelIconKeys = [
  "home",
  "groceries",
  "food",
  "transport",
  "shopping",
  "health",
  "education",
  "utilities",
  "leisure",
  "travel",
  "work",
  "extras",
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

/** Words of a category name, in both languages, and the icons that show them, best first. */
const iconWords: readonly (readonly [RegExp, ...LabelIconKey[]])[] = [
  [
    /\b(super)?mercados?\b|\bfeira\b|\bhortifruti\b|\bgrocer|\bsupermarket/,
    "groceries",
  ],
  [/\bpadaria|\bbakery|\bacougue|\bbutcher/, "groceries", "food"],
  [
    /\brestaurant|\bdelivery\b|\blanch|\bcafes?\b|\bcoffee|\bcomida|\balmoco|\bjantar|\bbar(es)?\b|\bfood\b|\bdining|\balimenta/,
    "food",
  ],
  [
    /\b(renda|trabalhos?|servicos?) extras?\b|\bbicos?\b|\bfreela|\bextra (income|work)|\bside (job|gig)|\boutras receitas|\bother income/,
    "extras",
  ],
  [/\bsalario|\bsalary|\bwages?\b|\bpaycheck|\btrabalho\b|\bwork\b/, "work"],
  [/\bassinaturas?\b|\bsubscription|\bstreaming/, "services"],
  [
    /\bcontas? (da|de) (casa|luz|agua|gas)\b|\bluz\b|\benergia\b|\bagua\b|\binternet\b|\butilit|\bhome bills/,
    "utilities",
  ],
  [
    /\bmoradia|\baluguel|\bcondominio|\bcasa\b|\bhous|\brent\b|\bhome\b/,
    "home",
  ],
  [
    /\btransport|\bcombustivel|\bgasolina|\buber\b|\btaxi|\bonibus|\bcarro\b|\bcar\b|\bfuel|\bgas station/,
    "transport",
  ],
  [
    /\bsaude|\bfarmacia|\bmedic|\bdentista|\bhealth|\bpharmacy|\bdoctor/,
    "health",
  ],
  [
    /\beducacao|\bescola|\bfaculdade|\bcursos?\b|\blivros?\b|\beducation|\bschool|\bcourses?\b|\bbooks?\b/,
    "education",
  ],
  [
    /\blazer|\bcinema|\bjogos?\b|\bleisure|\bentertainment|\bgames?\b/,
    "leisure",
  ],
  [/\bviage|\bferias|\btravel|\btrips?\b|\bvacation/, "travel"],
  [/\bpets?\b|\bveterinari|\bcachorro|\bgatos?\b/, "pets"],
  [/\bpresentes?\b|\bdoac|\bgifts?\b|\bdonation/, "gifts"],
  [
    /\broupas?\b|\bcalcados|\bvestuario|\bcloth|\bshoes/,
    "clothing",
    "shopping",
  ],
  [/\bcompras\b|\bshopping/, "shopping", "clothing"],
  [/\bfilh[oa]s?\b|\bfamilia|\bcriancas|\bfamily|\bkids|\bchild/, "family"],
  [
    /\bimpostos?\b|\btarifas?\b|\btaxas?\b|\bjuros|\brendimentos?\b|\btax(es)?\b|\bfees?\b|\binterest\b/,
    "finance",
  ],
];

/**
 * The icon that a category name suggests, or null when no word is known. Among the icons that fit,
 * one that no other category uses comes first; the meaning is never given up to be different.
 */
export function suggestedLabelIcon(
  name: string,
  taken: ReadonlySet<LabelIconKey> = new Set(),
): LabelIconKey | null {
  const plain = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const found = iconWords.find(([words]) => words.test(plain));
  if (!found) return null;
  const [, ...icons] = found;
  return icons.find((icon) => !taken.has(icon)) ?? icons[0]!;
}

/** The icons in use by the categories other than the one being edited. */
export const categoryIconsInUse = (
  labels: readonly { id: string; type: LabelType; icon?: LabelIconKey }[],
  except?: string,
) =>
  new Set(
    labels.flatMap((label) =>
      label.type === "category" && label.id !== except && label.icon
        ? [label.icon]
        : [],
    ),
  );
