import { labelIconCatalog } from "./label-icon-catalog";
import { starterLabels, starterLocales } from "./starter-labels";

type CatalogGroup = (typeof labelIconCatalog)[number];
export type LabelIconGroup = CatalogGroup["group"];
export type LabelIconKey = CatalogGroup["icons"][number][0];

const catalogEntries: readonly {
  group: LabelIconGroup;
  icon: LabelIconKey;
  words: string;
}[] = labelIconCatalog.flatMap(({ group, icons }) =>
  icons.map(([icon, words]) => ({ group, icon, words })),
);

export const labelIconKeys: readonly LabelIconKey[] = catalogEntries.map(
  ({ icon }) => icon,
);

const plainText = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * The catalog by group, only with the icons that `query` finds. Each word typed must start a word
 * of the icon's name on screen or of its search words, so "cafe" and "coffee" both find it.
 */
export function searchLabelIcons(
  query: string,
  nameOf: (icon: LabelIconKey) => string,
): { group: LabelIconGroup; icons: LabelIconKey[] }[] {
  const split = (text: string) =>
    plainText(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const typed = split(query);
  const groups = new Map<LabelIconGroup, LabelIconKey[]>();
  for (const { group, icon, words } of catalogEntries) {
    const known = split(`${nameOf(icon)} ${words}`);
    if (!typed.every((word) => known.some((item) => item.startsWith(word))))
      continue;
    groups.set(group, [...(groups.get(group) ?? []), icon]);
  }
  return [...groups].map(([group, icons]) => ({ group, icons }));
}

export type LabelType = "category" | "tag";

export function defaultLabelIcon(type: LabelType): LabelIconKey {
  return type === "tag" ? "tag" : "other";
}

/** Words of a category name, in both languages, and the icons that show them, best first. */
const iconWords: readonly (readonly [RegExp, ...LabelIconKey[]])[] = [
  // Names of one thing come before the wider subject they belong to.
  [/\b(plano|seguro) (de )?saude\b|\bhealth (plan|insurance)/, "health"],
  [/\bseguros?\b|\binsurance/, "shield"],
  [/\bracao\b|\bpet food/, "dog-bowl", "pets"],
  [/\bcachorr|\bdogs?\b/, "dog", "pets"],
  [/\bgat[oa]s?\b|\bcats?\b/, "cat", "pets"],
  [/\bbebes?\b|\bbaby|\bbabies/, "baby-carriage", "family"],
  [/\bbrinquedos?\b|\btoys?\b/, "horse-toy", "family"],
  [/\bacademia|\bmusculacao|\bgym\b|\bfitness/, "dumbbell"],
  [/\bfutebol|\bsoccer/, "ball-football"],
  [/\bnatacao|\bswimming/, "swimming"],
  [/\bdentista|\bdentist|\bodonto/, "dental", "health"],
  [/\bfarmacia|\bremedios?\b|\bpharmacy|\bmedicines?\b/, "pill", "health"],
  [/\bterapia|\bpsicolog|\btherapy/, "brain", "health"],
  [/\bcabelei|\bcabelo|\bbarbe(iro|aria)|\bhaircut|\bhairdress/, "scissors"],
  [/\bcombustivel|\bgasolina|\bfuel|\bgas station/, "gas-station", "transport"],
  [/\bestacionamento|\bparking/, "parking", "transport"],
  [/\bpedagios?\b|\btolls?\b/, "road", "transport"],
  [/\bonibus|\bbus\b/, "bus", "transport"],
  [/\bmetro\b|\btrem\b|\bsubway|\btrains?\b/, "train", "transport"],
  [/\bmotos?\b|\bmotocicleta|\bmotorcycle/, "motorbike", "transport"],
  [/\bbicicleta|\bbicycle/, "bike", "transport"],
  [/\bcarros?\b|\bcars?\b|\buber\b|\btaxi/, "car", "transport"],
  [/\bcafes?\b|\bcoffee/, "coffee", "food"],
  [/\bpizza/, "pizza", "food"],
  [/\bcervejas?\b|\bbar(es)?\b|\bbeers?\b/, "beer", "food"],
  [/\bchurrasco|\bbarbecue/, "grill", "food"],
  [/\bcinema|\bmovies?\b/, "movie", "leisure"],
  [/\b(video)?(jogos?|games?)\b/, "gamepad", "leisure"],
  [/\bmusicas?\b|\bmusic\b/, "music", "leisure"],
  [/\bingressos?\b|\bshows?\b|\btickets?\b/, "ticket", "leisure"],
  [/\blivros?\b|\bbooks?\b/, "book", "education"],
  [/\binternet\b|\bwi ?-?fi\b/, "wifi", "utilities"],
  [/\bcelular|\bcell ?phone|\bmobile phone/, "device-mobile", "utilities"],
  [/\bluz\b|\benergia\b|\belectricity/, "bolt", "utilities"],
  [/\bagua\b|\bwater\b/, "droplet", "utilities"],
  [/\bcondominio/, "building-community", "home"],
  [/\bmoveis\b|\bfurniture/, "sofa", "home"],
  [/\breformas?\b|\brenovation/, "hammer", "home"],
  [/\blimpeza|\bfaxina|\bdiarista|\bcleaning/, "bucket", "home"],
  [/\blavanderia|\blaundry/, "wash-machine", "home"],
  [/\bpraia|\bbeach/, "beach", "travel"],
  [/\bcasamento|\bwedding/, "hearts"],
  [/\bfestas?\b|\bpart(y|ies)\b/, "confetti"],
  [/\bnatal\b|\bchristmas/, "christmas-tree", "gifts"],
  [/\bigreja|\bdizimo|\bchurch|\btithe/, "building-church"],
  [/\bdoac|\bdonation/, "heart-handshake", "gifts"],
  [/\bcalcados|\bsapatos?\b|\bshoes/, "shoe", "clothing"],
  [/\bcomputador|\beletronicos|\bcomputer|\belectronics/, "device-laptop"],
  [/\bpoupanca|\bsavings/, "pig-money"],
  [/\bemprestimo|\bfinanciamento|\bloans?\b|\bmortgage/, "building-bank"],
  [
    /\b(super)?mercados?\b|\bfeira\b|\bhortifruti\b|\bgrocer|\bsupermarket/,
    "groceries",
  ],
  [/\bpadaria|\bbakery/, "bread", "groceries", "food"],
  [/\bacougue|\bbutcher/, "meat", "groceries", "food"],
  [
    /\brestaurant|\bdelivery\b|\blanch|\bcomida|\balmoco|\bjantar|\bfood\b|\bdining|\balimenta/,
    "food",
  ],
  [
    /\b(renda|trabalhos?|servicos?) extras?\b|\bbicos?\b|\bfreela|\bextra (income|work)|\bside (job|gig)|\boutras receitas|\bother income/,
    "extras",
  ],
  [/\bsalario|\bsalary|\bwages?\b|\bpaycheck|\btrabalho\b|\bwork\b/, "work"],
  [/\bassinaturas?\b|\bsubscription|\bstreaming/, "services"],
  [
    /\bcontas? (da|de) (casa|luz|agua|gas)\b|\butilit|\bhome bills/,
    "utilities",
  ],
  [/\bmoradia|\baluguel|\bcasa\b|\bhous|\brent\b|\bhome\b/, "home"],
  [/\btransport/, "transport"],
  [/\bsaude|\bmedic|\bhealth|\bdoctor/, "health"],
  [
    /\beducacao|\bescola|\bfaculdade|\bcursos?\b|\beducation|\bschool|\bcourses?\b/,
    "education",
  ],
  [/\blazer|\bleisure|\bentertainment/, "leisure"],
  [/\bviage|\bferias|\btravel|\btrips?\b|\bvacation/, "travel"],
  [/\bpets?\b|\bveterinar/, "pets"],
  [/\bpresentes?\b|\bgifts?\b/, "gifts"],
  [/\broupas?\b|\bvestuario|\bcloth/, "clothing", "shopping"],
  [/\bcompras\b|\bshopping/, "shopping", "clothing"],
  [/\bfilh[oa]s?\b|\bfamilia|\bcriancas|\bfamily|\bkids|\bchild/, "family"],
  [
    /\bimpostos?\b|\btarifas?\b|\btaxas?\b|\bjuros|\brendimentos?\b|\btax(es)?\b|\bfees?\b|\binterest\b/,
    "finance",
  ],
];

/** A ready-made category is always shown by its own icon. */
const readyIcons = new Map(
  starterLocales.flatMap((locale) =>
    starterLabels(locale).map(({ name, icon }) => [plainText(name), icon]),
  ),
);

/**
 * The icon that a category name suggests, or null when no word is known. Among the icons that fit,
 * one that no other category uses comes first; the meaning is never given up to be different.
 */
export function suggestedLabelIcon(
  name: string,
  taken: ReadonlySet<LabelIconKey> = new Set(),
): LabelIconKey | null {
  const plain = plainText(name);
  const found = iconWords.find(([words]) => words.test(plain));
  const ready = readyIcons.get(plain.trim());
  const icons = [
    ...(ready ? [ready] : []),
    ...(found?.slice(1) ?? []),
  ] as LabelIconKey[];
  if (!icons.length) return null;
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
