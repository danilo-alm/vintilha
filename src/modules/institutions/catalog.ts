/**
 * Public identifiers, never connectivity claims. Logos and colors come only from
 * the community SVG collection; see docs/identidade-instituicoes.md for provenance.
 * An entry without them could not be validated and uses the neutral fallback.
 */
export const institutions = [
  {
    id: "bb",
    name: "Banco do Brasil",
    aliases: ["BB"],
    accent: "#FCFC30",
    secondaryAccent: "#465EFF",
    logo: "/institutions/bb.svg",
  },
  {
    id: "bnb",
    name: "Banco do Nordeste",
    shortName: "BNB",
    accent: "#A6193C",
    secondaryAccent: "#F68B1F",
    logo: "/institutions/bnb.svg",
  },
  {
    id: "bradesco",
    name: "Bradesco",
    accent: "#DE0433",
    secondaryAccent: "#9F084E",
    logo: "/institutions/bradesco.svg",
  },
  {
    id: "btg",
    name: "BTG Pactual",
    legalNames: ["BTG"],
    accent: "#10408D",
    logo: "/institutions/btg.svg",
  },
  {
    id: "c6",
    name: "C6 Bank",
    legalNames: ["C6"],
    logo: "/institutions/c6.svg",
  },
  {
    id: "caixa",
    name: "Caixa Econômica Federal",
    shortName: "Caixa",
    feminine: true,
    aliases: ["CEF"],
    logo: "/institutions/caixa.svg",
  },
  {
    id: "inter",
    name: "Inter",
    accent: "#FF7A00",
    logo: "/institutions/inter.svg",
  },
  {
    id: "itau",
    name: "Itaú",
    aliases: ["Itaú Unibanco"],
    logo: "/institutions/itau.svg",
  },
  {
    id: "mercado-pago",
    name: "Mercado Pago",
    legalNames: ["MercadoPago"],
    logo: "/institutions/mercado-pago.svg",
  },
  {
    id: "neon",
    name: "Neon",
    accent: "#00A8FC",
    secondaryAccent: "#00EEF4",
    logo: "/institutions/neon.svg",
  },
  {
    id: "nubank",
    name: "Nubank",
    legalNames: ["Nu Pagamentos", "Nu Financeira", "Nu Invest", "NuInvest"],
    accent: "#5D0599",
    secondaryAccent: "#CBA5FD",
    logo: "/institutions/nubank.svg",
  },
  {
    id: "pagbank",
    name: "PagBank",
    aliases: ["PagSeguro"],
    accent: "#A6DBD9",
    secondaryAccent: "#F5DE3E",
    logo: "/institutions/pagbank.svg",
  },
  {
    id: "picpay",
    name: "PicPay",
    accent: "#21C25E",
    logo: "/institutions/picpay.svg",
  },
  {
    id: "safra",
    name: "Safra",
    accent: "#1E2044",
    logo: "/institutions/safra.svg",
  },
  { id: "santander", name: "Santander", logo: "/institutions/santander.svg" },
  {
    id: "sicoob",
    name: "Sicoob",
    accent: "#00AC9A",
    secondaryAccent: "#BCD530",
    logo: "/institutions/sicoob.svg",
  },
  {
    id: "sicredi",
    name: "Sicredi",
    accent: "#64C832",
    secondaryAccent: "#146E37",
    logo: "/institutions/sicredi.svg",
  },
  {
    id: "xp",
    name: "XP",
    feminine: true,
    logo: "/institutions/xp.svg",
  },
] satisfies {
  id: string;
  name: string;
  /** What people call it, where the full name does not fit. */
  shortName?: string;
  /** Takes "da" instead of "do" in Portuguese. */
  feminine?: boolean;
  /** Other names it is searched by; never shown. */
  aliases?: readonly string[];
  /** What else a connected institution writes for it; only `institutionNamed` reads it. */
  legalNames?: readonly string[];
  accent?: string;
  secondaryAccent?: string;
  logo?: string;
}[];

export function findInstitution(id: string | null) {
  return institutions.find((institution) => institution.id === id);
}
