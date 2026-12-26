import { findInstitution, institutions } from "./catalog";

type Institution = (typeof institutions)[number];

/**
 * The banks with most customers, in the order of the ranking, so that opening an account starts
 * from the likely ones. Source: Banco Central do Brasil, complaints ranking of banks, 3rd quarter
 * of 2026, column "Quantidade total de clientes – CCS e SCR", read on 2026-12-23:
 * https://www3.bcb.gov.br/rdrweb/rest/ext/ranking/arquivo?ano=2026&periodicidade=TRIMESTRAL&periodo=3&tipo=Bancos+e+financeiras
 * An exception of D-67, for these suggestions only: everywhere else no institution comes first.
 */
export const mostUsedInstitutions = [
  "caixa",
  "nubank",
  "bradesco",
  "itau",
  "bb",
  "mercado-pago",
].map((id) => findInstitution(id)!);

/** The banks where the person has an active account, once each and in alphabetical order. */
export function institutionsInUse(
  accounts: readonly { institutionId: string | null; archived?: boolean }[],
): Institution[] {
  const used = new Set(
    accounts
      .filter((account) => !account.archived)
      .map((account) => account.institutionId),
  );
  return institutions.filter((institution) => used.has(institution.id));
}

/** A card usually comes from a bank the person already has; without one, the most used stand in. */
export function institutionsForCard(
  accounts: Parameters<typeof institutionsInUse>[0],
): Institution[] {
  const used = institutionsInUse(accounts);
  return used.length ? used : mostUsedInstitutions;
}

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const joined = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Whether what was typed names it: each word starts one of its words ("Banco Inter" is Inter), or
 * all of it, without spaces, starts one of its names.
 */
export function answersTo(names: readonly string[], typed: string) {
  const words = names.flatMap((name) => plain(name).split(/\s+/u));
  const wanted = joined(typed);
  const parts = plain(typed).split(/\s+/u);
  return (
    parts.every(
      (part) =>
        (part === "banco" && parts.length > 1) ||
        words.some((word) => word.startsWith(part)),
    ) ||
    (wanted !== "" && names.some((name) => joined(name).startsWith(wanted)))
  );
}

/** The banks a typed name can mean, by the full name, the everyday one or the initials. */
export const searchInstitutions = (typed: string): Institution[] =>
  institutions.filter(({ name, shortName, aliases }) =>
    answersTo(
      [name, ...(shortName ? [shortName] : []), ...(aliases ?? [])],
      typed,
    ),
  );

const spaced = (text: string) =>
  ` ${plain(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/**
 * The bank a longer name states, such as a legal name or a connected account: one of its names has
 * to appear in it as whole words. Nothing is guessed when it states none, or more than one.
 */
export function institutionNamed(text: string): Institution | null {
  const words = spaced(text);
  const found = institutions.filter(
    ({ name, shortName, aliases, legalNames }) =>
      [name, shortName, ...(aliases ?? []), ...(legalNames ?? [])].some(
        (known) => known && words.includes(spaced(known)),
      ),
  );
  return found.length === 1 ? found[0]! : null;
}
