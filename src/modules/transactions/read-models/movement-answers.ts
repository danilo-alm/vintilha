import {
  addMonths,
  chargeAmountProblem,
  closingDate,
  dueDate,
  splitInstallments,
  suggestCycle,
  type Card,
  type Charge,
  type ChargeDetails,
  type ChargeKind,
} from "@/modules/cards/domain/card";
import { chargeDetailsSchema } from "@/modules/cards/contracts/validation";
import type { CurrencyCode } from "@/modules/currencies/domain/fx";
import { contractProblems } from "@/modules/flows/contracts/problems";
import { detailsSchema } from "../contracts/validation";
import {
  matchingRule,
  normalized,
  type Entry,
  type EntryDetails,
  type Rule,
} from "../domain/ledger";
import type { DescriptionSuggestion } from "./payees";
import { normalizeAmount, splitBalance } from "./split-balance";

/**
 * Adding or correcting a movement, whichever place the money left or reached. The person says
 * where; an account makes it a ledger movement and a card makes it a charge, each with its own
 * contract. Empty answers follow what is already known until the person says otherwise.
 */
export interface MovementAnswers {
  kind: EntryDetails["kind"];
  /** Only for a card. */
  chargeKind: ChargeKind;
  amount: string;
  description: string;
  /** Payee chosen while describing; it counts while the description still names it. */
  known: string;
  /** null follows the description. */
  payee: string | null;
  /** Account or card; "" is the usual one. */
  placeId: string;
  destinationId: string;
  date: string;
  /** null is the same day. */
  destinationDate: string | null;
  destinationAmount: string;
  /** null follows the rules and the last time; "" is no category. */
  categoryId: string | null;
  parts: MovementPart[] | null;
  tagIds: string[];
  notes: string;
  status: EntryDetails["status"];
  direction: "in" | "out";
  installments: number;
  /** Records this installment alone; null is the whole purchase. */
  installmentNumber: number | null;
  /** "" is the statement the closing day suggests. */
  cycle: string;
  refundOf: string;
}
export interface MovementPart {
  /** Stable while editing; a part saved earlier keeps its server id too. */
  key: string;
  id?: string;
  categoryId: string;
  amount: string;
  note: string;
}
export interface MovementAccount {
  id: string;
  nickname: string;
  currency: string;
  archived?: boolean;
}
export type MovementCard = Pick<Card, "id" | "nickname" | "closingDay"> &
  Partial<Pick<Card, "dueDay" | "termsHistory">>;
export interface UsualPlaces {
  expense: string | null;
  income: string | null;
  transfer: { from: string; to: string } | null;
}
export interface MovementContext {
  accounts: readonly MovementAccount[];
  cards: readonly MovementCard[];
  /** The place this form belongs to; it is not asked. */
  fixedPlaceId?: string;
  usual?: UsualPlaces | null;
  suggestions?: readonly DescriptionSuggestion[];
  rules?: readonly Rule[];
  /** Categories that still exist. */
  categoryIds: readonly string[];
  /** Those among them that name money that comes in. */
  incomeCategoryIds?: readonly string[];
  /** `available` is what a refund may still credit to that purchase. */
  purchases?: readonly { id: string; available?: string }[];
  /** Already refunded from the purchase being corrected. */
  refunded?: string | null;
  /** What an own transfer is called while the person writes nothing. */
  nameTransfer?: (destination: string) => string;
}

export const newMovement = (
  date: string,
  given: Partial<MovementAnswers> = {},
): MovementAnswers => ({
  kind: "expense",
  chargeKind: "purchase",
  amount: "",
  description: "",
  known: "",
  payee: null,
  placeId: "",
  destinationId: "",
  date,
  destinationDate: null,
  destinationAmount: "",
  categoryId: null,
  parts: null,
  tagIds: [],
  notes: "",
  status: "posted",
  direction: "in",
  installments: 1,
  installmentNumber: null,
  cycle: "",
  refundOf: "",
  ...given,
});

/** A recorded movement: nothing in it follows a suggestion. */
export const entryAnswers = (entry: EntryDetails) =>
  newMovement(entry.date, {
    kind: entry.kind,
    amount: entry.amount,
    description: entry.description,
    payee: entry.payee,
    placeId: entry.accountId,
    destinationId: entry.destinationAccountId ?? "",
    destinationDate:
      entry.destinationDate === entry.date ? null : entry.destinationDate,
    destinationAmount: entry.destinationAmount ?? "",
    categoryId: entry.categoryId ?? "",
    parts: entry.splits?.length
      ? entry.splits.map((part) => ({
          key: part.id,
          id: part.id,
          categoryId: part.categoryId ?? "",
          amount: part.amount,
          note: part.note,
        }))
      : null,
    tagIds: entry.tagIds,
    notes: entry.notes,
    status: entry.status,
    direction: entry.direction ?? "in",
  });

export const chargeAnswers = (
  charge: Omit<Charge, "requestId">,
): MovementAnswers =>
  newMovement(charge.date, {
    chargeKind: charge.kind,
    amount: charge.amount,
    description: charge.description,
    payee: charge.merchant,
    placeId: charge.cardId,
    categoryId: charge.categoryId ?? "",
    installments: charge.installments,
    installmentNumber: charge.installmentNumber,
    cycle: charge.firstCycle,
    refundOf: charge.refundOf ?? "",
  });

const remembered = 10;
/** The most frequent of the latest ones; between equals, the latest. */
function usualOf(ids: readonly string[]) {
  const latest = ids.slice(0, remembered);
  const times = (id: string) => latest.filter((item) => item === id).length;
  return latest.reduce<string | null>(
    (best, id) => (best === null || times(id) > times(best) ? id : best),
    null,
  );
}
/** Where the person usually records each kind, from what they typed themselves. */
export function usualPlaces({
  entries,
  charges,
}: {
  entries: readonly Pick<
    Entry,
    | "kind"
    | "date"
    | "accountId"
    | "destinationAccountId"
    | "origin"
    | "cardPayment"
  >[];
  charges: readonly Pick<Charge, "kind" | "date" | "cardId" | "externalId">[];
}): UsualPlaces {
  const typed = entries
    .filter((entry) => entry.origin.type === "manual" && !entry.cardPayment)
    .map((entry) => ({ ...entry, at: entry.origin.recordedAt }));
  const latest = <T extends { date: string; at: string }>(items: T[]) =>
    items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at),
    );
  const pair = usualOf(
    latest(typed.filter(({ kind }) => kind === "transfer")).map(
      ({ accountId, destinationAccountId }) =>
        `${accountId}|${destinationAccountId}`,
    ),
  )?.split("|");
  return {
    expense: usualOf(
      latest([
        ...typed
          .filter(({ kind }) => kind === "expense")
          .map(({ date, at, accountId }) => ({ date, at, place: accountId })),
        ...charges
          .filter(({ kind, externalId }) => kind === "purchase" && !externalId)
          .map(({ date, cardId }) => ({ date, at: "", place: cardId })),
      ]).map(({ place }) => place),
    ),
    income: usualOf(
      latest(typed.filter(({ kind }) => kind === "income")).map(
        ({ accountId }) => accountId,
      ),
    ),
    transfer: pair ? { from: pair[0]!, to: pair[1]! } : null,
  };
}

const plannedKinds: readonly ChargeKind[] = ["purchase", "fee"];

/** The answers with everything that is only followed filled in. */
export function movementView(
  answers: MovementAnswers,
  context: MovementContext,
) {
  const { accounts, suggestions = [], usual } = context;
  const { kind } = answers;
  const transfer = kind === "transfer";
  // The other end was chosen first: this one does not start on the same account.
  const free = (id: string) => !transfer || id !== answers.destinationId;
  const cards = kind === "expense" ? context.cards : [];
  const usable = (id: string | null | undefined) =>
    id &&
    free(id) &&
    (cards.some((card) => card.id === id) ||
      accounts.some((account) => account.id === id && !account.archived))
      ? id
      : "";
  const known = (id: string) =>
    [...accounts, ...cards].some((place) => place.id === id) ? id : "";
  const placeId =
    context.fixedPlaceId ||
    known(answers.placeId) ||
    usable(
      transfer
        ? usual?.transfer?.from
        : kind === "income" || kind === "expense"
          ? usual?.[kind]
          : null,
    ) ||
    (accounts.find((account) => !account.archived && free(account.id))?.id ??
      cards[0]?.id ??
      accounts[0]?.id ??
      "");
  const card = cards.find(({ id }) => id === placeId) ?? null;
  const account = accounts.find(({ id }) => id === placeId) ?? null;
  const others = accounts.filter(
    (item) => item.id !== placeId && !item.archived,
  );
  const usualDestination =
    usual?.transfer?.from === placeId
      ? others.find(({ id }) => id === usual.transfer!.to)
      : undefined;
  const destination = transfer
    ? (accounts.find(({ id }) => id === answers.destinationId) ??
      usualDestination ??
      (others.length === 1 ? others[0]! : null))
    : null;
  const currency = (account?.currency ?? "BRL") as CurrencyCode;
  const crossCurrency = !!destination && destination.currency !== currency;

  const refund = !!card && answers.chargeKind === "refund";
  const planned = !!card && plannedKinds.includes(answers.chargeKind);
  const categorized = card ? !refund : kind === "expense" || kind === "income";
  const side = kind === "income" ? "income" : "expense";
  const text = normalized(answers.description);
  const described = suggestions.find(({ name }) => normalized(name) === text);
  const followed =
    answers.known && text.includes(normalized(answers.known))
      ? answers.known
      : described?.payee
        ? described.name
        : "";
  const payee = answers.payee ?? (transfer || refund ? "" : followed);
  const description =
    !answers.description.trim() && destination && context.nameTransfer
      ? context.nameTransfer(destination.nickname)
      : answers.description;
  const existing = (id: string | null | undefined) =>
    id && context.categoryIds.includes(id) ? id : null;
  const ruled =
    categorized && !card && answers.categoryId === null
      ? existing(
          matchingRule(context.rules ?? [], {
            kind,
            description,
            payee,
            accountId: placeId,
          })?.setCategoryId,
        )
      : null;
  const usualCategory = existing(
    (
      suggestions.find(
        ({ name }) => payee && normalized(name) === normalized(payee),
      ) ?? described
    )?.categories[side],
  );
  const categoryId = answers.categoryId ?? ruled ?? usualCategory ?? "";
  return {
    placeId,
    card,
    account,
    destination,
    currency,
    crossCurrency,
    transfer,
    refund,
    planned,
    categorized,
    /** Adjustments and reimbursements move money either way. */
    directed: kind === "adjustment" || kind === "reimbursement",
    payee,
    description,
    categoryId,
    /** Why there is a category nobody chose. */
    categoryFrom:
      answers.categoryId !== null || !categoryId
        ? null
        : ruled
          ? ("rule" as const)
          : ("payee" as const),
    destinationDate: answers.destinationDate ?? answers.date,
    installments: planned ? answers.installments : 1,
    installmentNumber: planned ? answers.installmentNumber : null,
    cycle:
      answers.cycle ||
      (card && answers.date ? suggestCycle(card, answers.date) : ""),
    refundOf: refund
      ? // The only one is the answer; among several, a guess could credit the wrong purchase.
        answers.refundOf ||
        (context.purchases?.length === 1 ? context.purchases[0]!.id : "")
      : "",
  };
}
export type MovementView = ReturnType<typeof movementView>;

/** What the server receives: a ledger movement or a charge of a card. */
export function movementDetails(
  answers: MovementAnswers,
  context: MovementContext,
):
  | { target: "entry"; details: Record<keyof EntryDetails, unknown> }
  | { target: "charge"; cardId: string; details: Partial<ChargeDetails> } {
  const view = movementView(answers, context);
  const amount = normalizeAmount(answers.amount);
  if (view.card)
    return {
      target: "charge",
      cardId: view.card.id,
      details: {
        kind: answers.chargeKind,
        date: answers.date,
        description: view.description.trim(),
        merchant: view.payee.trim(),
        amount,
        installments: view.installments,
        installmentNumber: view.installmentNumber,
        firstCycle: view.cycle,
        categoryId: view.refund ? null : view.categoryId || null,
        refundOf: view.refundOf || null,
      },
    };
  const splits = view.categorized ? answers.parts : null;
  const details = {
    kind: answers.kind,
    amount,
    currency: view.currency,
    accountId: view.placeId,
    destinationAccountId: view.destination?.id ?? null,
    date: answers.date,
    destinationDate: view.transfer ? view.destinationDate : null,
    description: view.description,
    payee: view.payee,
    notes: answers.notes,
    categoryId: view.categorized && !splits ? view.categoryId || null : null,
    tagIds: answers.tagIds,
    status: answers.status,
    direction: view.directed ? answers.direction : null,
    destinationAmount: view.crossCurrency
      ? normalizeAmount(answers.destinationAmount)
      : null,
    destinationCurrency: view.crossCurrency ? view.destination!.currency : null,
    splits: splits
      ? splits.map((part) => ({
          ...(part.id ? { id: part.id } : {}),
          categoryId: part.categoryId || null,
          amount: normalizeAmount(part.amount),
          note: part.note.trim(),
        }))
      : null,
  };
  return {
    target: "entry",
    details: details as Record<keyof EntryDetails, unknown>,
  };
}

const entryFields = {
  accountId: "placeId",
  currency: "placeId",
  destinationAccountId: "destinationId",
  destinationCurrency: "destinationId",
};
const chargeFields = {
  merchant: "payee",
  firstCycle: "cycle",
  installmentNumber: "installments",
};
/** What the contract would refuse, by the name of the answer to fix. */
export function movementProblems(
  answers: MovementAnswers,
  context: MovementContext,
): string[] {
  const payload = movementDetails(answers, context);
  if (payload.target === "charge") {
    const { details } = payload;
    const problems = contractProblems(chargeDetailsSchema, details, {
      ...chargeFields,
      "": "refundOf",
    });
    const refund = details.kind === "refund";
    if (refund && !details.refundOf && !problems.includes("refundOf"))
      problems.push("refundOf");
    if (problems.includes("amount")) return problems;
    const excess = chargeAmountProblem(details.amount!, {
      refunded: context.refunded,
      refundLimit: refund
        ? context.purchases?.find(({ id }) => id === details.refundOf)
            ?.available
        : null,
    });
    return excess ? [...problems, excess] : problems;
  }
  const { details } = payload;
  // The parts are judged as a whole, against the total being typed.
  const problems = contractProblems(
    detailsSchema,
    { ...details, splits: null },
    entryFields,
  ).filter(Boolean);
  // The contract compares the two accounts only once every other field is right.
  if (
    details.kind === "transfer" &&
    !problems.includes("destinationId") &&
    contractProblems(
      detailsSchema,
      {
        ...details,
        amount: "1",
        date: "2000-01-01",
        destinationDate: "2000-01-01",
        description: "-",
        payee: "",
        notes: "",
        destinationAmount: details.destinationAmount === null ? null : "1",
      },
      { "": "destinationId" },
    ).includes("destinationId")
  )
    problems.push("destinationId");
  if (details.splits && !splitBalance(answers.amount, answers.parts!).ready)
    problems.push("splits");
  return problems;
}

/** A name chosen while describing: who it is, unless the text names nobody. */
export const describedAs = (
  answers: MovementAnswers,
  suggestion: DescriptionSuggestion,
): MovementAnswers => ({
  ...answers,
  description: suggestion.name,
  known: suggestion.payee ? suggestion.name : "",
  payee: null,
  categoryId: answers.categoryId || null,
});

/** Another place; the other end of a transfer gives way instead of being the same account. */
export function placedAt(
  answers: MovementAnswers,
  context: MovementContext,
  end: "placeId" | "destinationId",
  id: string,
): MovementAnswers {
  const view = movementView(answers, context);
  const other = end === "placeId" ? "destinationId" : "placeId";
  const taken = end === "placeId" ? view.destination?.id : view.placeId;
  const left = end === "placeId" ? view.placeId : (view.destination?.id ?? "");
  return {
    ...answers,
    [end]: id,
    ...(view.transfer && taken === id ? { [other]: left } : {}),
    // The suggested statement belongs to the card it came from.
    ...(end === "placeId" ? { cycle: "" } : {}),
  };
}

/** Installments of the same amount together, in order: 1 of 33,34 and 2 of 33,33. */
export function installmentGroups(amount: string, count: number) {
  const total = normalizeAmount(amount);
  if (!chargeDetailsSchema.shape.amount.safeParse(total).success) return [];
  const groups: { count: number; amount: string }[] = [];
  for (const part of splitInstallments(total, count)) {
    const last = groups.at(-1);
    if (last?.amount === part) last.count += 1;
    else groups.push({ count: 1, amount: part });
  }
  return groups;
}

/** Accounts and cards at one tap: the usual one, then the others in their own order. */
export function quickPlaces(
  context: Pick<MovementContext, "accounts" | "cards" | "usual">,
  kind: MovementAnswers["kind"],
  limit = 3,
) {
  const usual =
    kind === "expense" || kind === "income"
      ? context.usual?.[kind]
      : context.usual?.transfer?.from;
  const accounts = context.accounts.filter(({ archived }) => !archived);
  const cards = kind === "expense" ? context.cards : [];
  // A card has its place among the few even when there are many accounts.
  const mixed = [
    ...accounts.slice(0, cards.length ? limit - 1 : limit),
    ...cards,
    ...accounts.slice(limit - 1),
  ].map(({ id }) => id);
  return [
    ...new Set([...(usual && mixed.includes(usual) ? [usual] : []), ...mixed]),
  ].slice(0, limit);
}

/**
 * Categories at one tap: those of the names used the most, then the first ones registered. An
 * income never starts from categories of spending, nor a purchase from the salary.
 */
export function quickCategories(
  context: Pick<
    MovementContext,
    "suggestions" | "categoryIds" | "incomeCategoryIds"
  >,
  side: "income" | "expense",
  limit = 3,
) {
  const used = (context.suggestions ?? []).flatMap(
    ({ categories }) => categories[side] ?? [],
  );
  const incomes = context.incomeCategoryIds ?? [];
  const registered =
    side === "income"
      ? incomes
      : context.categoryIds.filter((id) => !incomes.includes(id));
  return [...new Set([...used, ...registered])]
    .filter((id) => context.categoryIds.includes(id))
    .slice(0, limit);
}

/** When a purchase leaves the account: the statement that takes it, and every installment after. */
export function purchaseSteps(
  answers: MovementAnswers,
  context: MovementContext,
) {
  const { card, planned, installments, installmentNumber, cycle } =
    movementView(answers, context);
  const groups = installmentGroups(answers.amount, installments);
  if (
    !card?.dueDay ||
    !planned ||
    installmentNumber !== null ||
    !cycle ||
    !answers.date ||
    !groups.length
  )
    return null;
  const terms = { ...card, dueDay: card.dueDay };
  return {
    date: answers.date,
    amount: normalizeAmount(answers.amount),
    closing: closingDate(terms, cycle),
    due: dueDate(terms, cycle),
    lastDue: dueDate(terms, addMonths(cycle, installments - 1)),
    first: groups[0]!.amount,
    groups,
  };
}
export type PurchaseSteps = NonNullable<ReturnType<typeof purchaseSteps>>;

export const maxInstallments = 48;

/** Statements around the suggested one, keeping the one already chosen. */
export function cycleChoices(suggested: string, chosen: string) {
  if (!suggested) return chosen ? [chosen] : [];
  const around = Array.from({ length: 25 }, (_, index) =>
    addMonths(suggested, index - 12),
  );
  return chosen && !around.includes(chosen)
    ? [...around, chosen].sort()
    : around;
}
