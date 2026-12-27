import type { LabelIconKey } from "./label-icon";

export const starterLocales = ["pt-BR", "en"] as const;
export type StarterLocale = (typeof starterLocales)[number];

type Ready = readonly [ptBR: string, en: string, icon: LabelIconKey];

/**
 * A usable set for someone starting out: each group, then what it has inside. Once created they are
 * ordinary categories. The icon is unique, so it also names the subject for whoever classifies a
 * movement before it gets here; a subject of the bank has its own category in this list.
 */
const groups: readonly {
  group: Ready;
  /** Names money that comes in. */
  income?: true;
  inside?: readonly Ready[];
}[] = [
  { group: ["Mercado", "Groceries", "groceries"] },
  {
    group: ["Restaurantes e delivery", "Restaurants and delivery", "food"],
    inside: [
      ["Restaurantes e bares", "Restaurants and bars", "chef-hat"],
      ["Delivery", "Delivery", "scooter"],
    ],
  },
  {
    group: ["Compras", "Shopping", "shopping"],
    inside: [
      ["Compras online", "Online shopping", "shopping-bag"],
      ["Eletrônicos", "Electronics", "device-laptop"],
      ["Roupas", "Clothes", "clothing"],
      ["Pets", "Pets", "pets"],
      ["Artigos infantis", "Kids and toys", "horse-toy"],
      ["Livraria", "Bookstore", "books"],
      ["Artigos esportivos", "Sports goods", "ball-basketball"],
      ["Papelaria", "Office supplies", "pencil"],
    ],
  },
  {
    group: ["Moradia", "Housing", "home"],
    inside: [
      ["Aluguel", "Rent", "key"],
      ["Artigos para casa", "Houseware", "sofa"],
      ["IPTU", "Property tax", "building-cottage"],
    ],
  },
  {
    group: ["Contas da casa", "Utilities", "utilities"],
    inside: [
      ["Água", "Water", "droplet"],
      ["Luz", "Electricity", "bolt"],
      ["Gás", "Gas", "fire"],
    ],
  },
  {
    group: ["Telefone e internet", "Phone and internet", "phone"],
    inside: [
      ["Internet", "Internet", "wifi"],
      ["Celular", "Mobile phone", "device-mobile"],
      ["TV", "TV", "device-tv"],
    ],
  },
  {
    group: ["Transporte", "Transport", "transport"],
    inside: [
      ["Táxi e aplicativos", "Taxi and ride-hailing", "car"],
      ["Transporte público", "Public transport", "bus"],
      ["Aluguel de carro", "Car rental", "steering-wheel"],
      ["Bicicleta", "Bicycle", "bike"],
      ["Combustível", "Fuel", "gas-station"],
      ["Estacionamento", "Parking", "parking"],
      ["Pedágio", "Tolls", "road"],
      ["IPVA e licenciamento", "Vehicle taxes", "certificate"],
      ["Manutenção do veículo", "Vehicle maintenance", "tools"],
      ["Multas de trânsito", "Traffic tickets", "traffic-lights"],
    ],
  },
  {
    group: ["Saúde", "Health", "health"],
    inside: [
      ["Farmácia", "Pharmacy", "pill"],
      ["Dentista", "Dentist", "dental"],
      ["Ótica", "Optician", "eyeglass"],
      ["Consultas e exames", "Clinics and labs", "stethoscope"],
    ],
  },
  {
    group: ["Bem-estar", "Wellness", "yoga"],
    inside: [
      ["Academia", "Gym", "dumbbell"],
      ["Prática de esportes", "Sports practice", "ball-football"],
      ["Cuidados pessoais", "Personal care", "massage"],
    ],
  },
  {
    group: ["Educação", "Education", "education"],
    inside: [
      ["Cursos online", "Online courses", "chalkboard"],
      ["Faculdade", "University", "book"],
      ["Escola", "School", "backpack"],
      ["Creche", "Kindergarten", "baby-bottle"],
    ],
  },
  {
    group: ["Lazer", "Leisure", "leisure"],
    inside: [
      ["Estádios e arenas", "Stadiums and arenas", "building-stadium"],
      ["Museus e passeios", "Museums and landmarks", "building-monument"],
      ["Cinema, teatro e shows", "Cinema, theater and concerts", "movie"],
    ],
  },
  {
    group: ["Assinaturas", "Subscriptions", "services"],
    inside: [
      ["Jogos", "Gaming", "gamepad"],
      ["Streaming de vídeo", "Video streaming", "film"],
      ["Streaming de música", "Music streaming", "music"],
    ],
  },
  {
    group: ["Viagens", "Travel", "travel"],
    inside: [
      ["Passagens aéreas", "Flights", "e-passport"],
      ["Hospedagem", "Accommodation", "bed"],
      ["Programas de milhas", "Mileage programs", "star"],
      ["Passagens de ônibus", "Bus tickets", "ticket"],
    ],
  },
  {
    group: ["Seguros", "Insurance", "shield"],
    inside: [
      ["Seguro de vida", "Life insurance", "umbrella"],
      ["Seguro residencial", "Home insurance", "lock"],
      ["Seguro saúde", "Health insurance", "heartbeat"],
      ["Seguro do veículo", "Vehicle insurance", "helmet"],
    ],
  },
  { group: ["Doações", "Donations", "heart-handshake"] },
  {
    group: ["Apostas", "Gambling", "dice"],
    inside: [
      ["Loteria", "Lottery", "clover"],
      ["Apostas online", "Online betting", "cards"],
    ],
  },
  { group: ["Pensão alimentícia", "Alimony", "family"] },
  {
    group: ["Impostos e tarifas", "Taxes and fees", "finance"],
    inside: [
      ["Imposto de renda", "Income tax", "tax"],
      ["Imposto sobre investimentos", "Investment taxes", "chart-line"],
      ["IOF", "Tax on financial operations", "percentage"],
      ["Tarifas da conta", "Account fees", "wallet"],
      ["Tarifas de transferência e saque", "Transfer and ATM fees", "cash"],
      ["Tarifas do cartão", "Credit card fees", "credit-card"],
    ],
  },
  {
    group: ["Empréstimos", "Loans", "building-bank"],
    inside: [
      ["Atraso e cheque especial", "Late payment and overdraft", "hourglass"],
      ["Juros", "Interest", "receipt"],
      ["Financiamento imobiliário", "Mortgage", "building"],
      ["Financiamento de veículo", "Vehicle financing", "motorbike"],
      ["Financiamento estudantil", "Student loan", "notebook"],
    ],
  },
  { group: ["Salário", "Salary", "work"], income: true },
  {
    group: ["Outras receitas", "Other income", "extras"],
    income: true,
    inside: [
      ["Aposentadoria", "Retirement", "armchair"],
      ["Atividade própria", "Own business", "businessplan"],
      ["Benefícios do governo", "Government aid", "id-badge"],
      ["Renda avulsa", "Occasional income", "coin"],
      ["Rendimentos", "Interest and dividends", "coins"],
      ["Cashback", "Cashback", "discount"],
    ],
  },
];

/** A group always comes before what it has inside; `parent` is the icon of the group. */
const starter = groups.flatMap(({ group, income, inside = [] }) =>
  [group, ...inside].map(([ptBR, en, icon]) => ({
    "pt-BR": ptBR,
    en,
    icon,
    parent: icon === group[2] ? null : group[2],
    income: !!income,
  })),
);
export const starterLabels = (locale: StarterLocale) =>
  starter.map((item) => ({
    name: item[locale],
    icon: item.icon,
    parent: item.parent,
  }));
/** The groups: what someone sees first of the set. */
export const starterCount = groups.length;
/** What the group of purchases was called before it had anything inside. */
export const formerShopping: Record<StarterLocale, string> = {
  "pt-BR": "Roupas e compras",
  en: "Clothes and shopping",
};
/** The icons that tell a category of money that comes in from the ones of spending. */
export const incomeLabelIcons: ReadonlySet<string> = new Set(
  starter.filter(({ income }) => income).map(({ icon }) => icon),
);
