import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { structurallyEqual } from "@/modules/common/domain/structural-equal";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { Money } from "@/modules/transactions/domain/ledger";
import type {
  cardChangeSchema,
  cardCreateSchema,
  chargeEditSchema,
  createChargeSchema,
  obligationSchema,
} from "../contracts/validation";
import {
  chargeAmountProblem,
  currentCycle,
  inferInstallmentGroups,
  refundedOf,
  withNewTerms,
  type Card,
  type CardDetails,
  type CardsState,
  type Charge,
  type ConnectedChargeMark,
  type Obligation,
} from "../domain/card";

const cardSubject = (id: string) =>
  ({ collection: "cards.cards", id }) as const;
const chargeSubject = (id: string) =>
  ({ collection: "cards.charges", id }) as const;

/** A card connected through Open Finance is created once per connection reference. */
export function createCard(
  state: CardsState,
  input: { details: CardDetails; connectionReference?: string },
  context: Pick<CommandContext, "newId">,
): Card {
  const { details, connectionReference } = input;
  if (connectionReference) {
    const existing = state.cards.find(
      (card) => card.connectionReference === connectionReference,
    );
    if (existing) return existing;
  }
  if (state.cards.length >= 100) throw new ApplicationFailure("capacity");
  const card: Card = {
    ...details,
    ...(connectionReference ? { connectionReference } : {}),
    id: context.newId(),
    version: 0,
    archived: false,
  };
  state.cards.push(card);
  return card;
}

/** A card with what its current statement already has, as one purchase without a category. */
export function createCardWithInvoice(
  state: CardsState,
  input: Omit<z.infer<typeof cardCreateSchema>, "openInvoice"> & {
    openInvoice: NonNullable<z.infer<typeof cardCreateSchema>["openInvoice"]>;
  },
  context: Pick<CommandContext, "newId" | "today">,
): Card {
  const { openInvoice, ...details } = input;
  const card = createCard(state, { details }, context);
  addCharge(
    state,
    {
      cardId: card.id,
      requestId: card.id,
      details: {
        ...openInvoice,
        kind: "purchase",
        date: context.today,
        merchant: "",
        installments: 1,
        installmentNumber: null,
        firstCycle: currentCycle(card, context.today),
        categoryId: null,
        refundOf: null,
      },
    },
    context,
  );
  return card;
}

/**
 * Edits or archives a card. New closing and due days keep past invoices as confirmed and start at
 * the chosen cycle, or at the current one.
 */
export function changeCard(
  state: CardsState,
  input: { id: string; change: z.infer<typeof cardChangeSchema> },
  context: Pick<CommandContext, "today">,
): Card {
  const { id, change } = input;
  const card = state.cards.find((item) => item.id === id);
  if (!card) throw new ApplicationFailure("notFound");
  if (card.version !== change.version)
    throw new ApplicationFailure("conflict", cardSubject(id));
  if (change.action === "edit") {
    const { closingDay, dueDay } = change.details;
    if (closingDay !== card.closingDay || dueDay !== card.dueDay) {
      const from =
        change.effectiveFromCycle ?? currentCycle(card, context.today);
      Object.assign(card, withNewTerms(card, { closingDay, dueDay }, from));
    }
    Object.assign(card, change.details);
  } else card.archived = change.archived;
  return card;
}

/**
 * Records a purchase or refund once per `requestId`. A refund never exceeds what is left of its
 * purchase; without a known total (isolated installment) the refundable amount is the installment.
 */
export function addCharge(
  state: CardsState,
  input: { cardId: string } & z.infer<typeof createChargeSchema>,
  context: Pick<CommandContext, "newId">,
): Charge {
  const { cardId, requestId, details } = input;
  const card = state.cards.find((item) => item.id === cardId);
  if (!card) throw new ApplicationFailure("notFound");
  const previous = state.charges.find(
    (item) => item.cardId === cardId && item.requestId === requestId,
  );
  const candidate = { ...details, cardId, requestId };
  if (previous) {
    const { id, version, ...rest } = previous;
    void id;
    void version;
    // Storage does not preserve key order: compare structurally.
    if (!structurallyEqual(rest, candidate))
      throw new ApplicationFailure("conflict");
    return previous;
  }
  if (card.archived) throw new ApplicationFailure("invalid");
  if (state.charges.length >= 2000) throw new ApplicationFailure("capacity");
  if (details.kind === "refund") {
    const origin = state.charges.find(
      (item) =>
        item.id === details.refundOf &&
        item.cardId === cardId &&
        item.kind === "purchase",
    );
    if (!origin) throw new ApplicationFailure("notFound");
    const refundLimit = new Money(origin.amount)
      .minus(refundedOf(state.charges, origin.id))
      .toFixed(2);
    if (chargeAmountProblem(details.amount, { refundLimit }))
      throw new ApplicationFailure("invalid");
  }
  const charge: Charge = { ...candidate, id: context.newId(), version: 0 };
  state.charges.push(charge);
  return charge;
}

/** Refunds tied to a purchase limit how far it can be corrected; nothing is rewritten silently. */
export function updateCharge(
  state: CardsState,
  input: { cardId: string; chargeId: string } & z.infer<
    typeof chargeEditSchema
  >,
): Charge {
  const { cardId, chargeId, version, details } = input;
  const charge = state.charges.find(
    (item) => item.id === chargeId && item.cardId === cardId,
  );
  if (!charge) throw new ApplicationFailure("notFound");
  if (charge.version !== version)
    throw new ApplicationFailure("conflict", chargeSubject(chargeId));
  if ((charge.kind === "refund") !== (details.kind === "refund"))
    throw new ApplicationFailure("invalid");
  const refunded = refundedOf(state.charges, charge.id).toFixed(2);
  if (chargeAmountProblem(details.amount, { refunded }))
    throw new ApplicationFailure("invalid");
  if (details.kind === "refund") {
    const origin = state.charges.find(
      (item) =>
        item.id === details.refundOf &&
        item.cardId === cardId &&
        item.kind === "purchase",
    );
    if (!origin) throw new ApplicationFailure("notFound");
    const refundLimit = new Money(origin.amount)
      .minus(refundedOf(state.charges, origin.id, charge.id))
      .toFixed(2);
    if (chargeAmountProblem(details.amount, { refundLimit }))
      throw new ApplicationFailure("invalid");
  }
  Object.assign(charge, details);
  return charge;
}

/** Removing a purchase with refunds would orphan the credit: the refunds go first. */
export function removeCharge(
  state: CardsState,
  input: { cardId: string; chargeId: string; version: number },
) {
  const { cardId, chargeId, version } = input;
  const charge = state.charges.find(
    (item) => item.id === chargeId && item.cardId === cardId,
  );
  if (!charge) throw new ApplicationFailure("notFound");
  if (charge.version !== version)
    throw new ApplicationFailure("conflict", chargeSubject(chargeId));
  if (state.charges.some((item) => item.refundOf === charge.id))
    throw new ApplicationFailure("conflict");
  state.charges = state.charges.filter((item) => item.id !== chargeId);
  return { id: chargeId };
}

/**
 * Finances a closed invoice or records its revolving credit, once per `requestId` (the obligation
 * id). Only what the invoice still owes can be financed.
 */
export function addObligation(
  state: CardsState,
  input: {
    cardId: string;
    outstanding: string;
  } & z.infer<typeof obligationSchema>,
): Obligation {
  const { cardId, outstanding, requestId, ...details } = input;
  const done = state.obligations.find((item) => item.id === requestId);
  if (done) return done;
  if (new Money(details.financedAmount).gt(outstanding))
    throw new ApplicationFailure("invalid");
  if (state.obligations.length >= 200) throw new ApplicationFailure("capacity");
  const obligation: Obligation = {
    ...details,
    id: requestId,
    version: 0,
    cardId,
  };
  state.obligations.push(obligation);
  return obligation;
}

export function removeObligation(
  state: CardsState,
  input: { cardId: string; id: string },
) {
  const { cardId, id } = input;
  if (
    !state.obligations.some((item) => item.id === id && item.cardId === cardId)
  )
    throw new ApplicationFailure("notFound");
  state.obligations = state.obligations.filter((item) => item.id !== id);
  return { id };
}

/** The person says these are one purchase: a decision, unlike the groups that are inferred. */
export function linkInstallments(
  state: CardsState,
  input: { cardId: string; chargeIds: readonly string[] },
  context: Pick<CommandContext, "newId">,
) {
  const selected = input.chargeIds.map((id) =>
    state.charges.find(
      (item) => item.id === id && item.cardId === input.cardId,
    ),
  );
  if (selected.some((item) => !item)) throw new ApplicationFailure("notFound");
  const charges = selected as Charge[];
  const numbers = charges.map((item) => item.installmentNumber);
  if (
    numbers.some((n) => n === null) ||
    new Set(numbers).size !== numbers.length ||
    new Set(charges.map((item) => item.installments)).size !== 1 ||
    charges.some((item) => item.planGroupId)
  )
    throw new ApplicationFailure("invalid");
  const groupId = context.newId();
  for (const item of charges) {
    item.planGroupId = groupId;
    delete item.planLink;
  }
  return { groupId, chargeIds: charges.map((item) => item.id) };
}

/** Restores isolated records and remembers it, so no later import associates them again. */
export function unlinkInstallments(
  state: CardsState,
  input: { cardId: string; groupId: string },
) {
  const members = state.charges.filter(
    (item) =>
      item.planGroupId === input.groupId && item.cardId === input.cardId,
  );
  if (!members.length) throw new ApplicationFailure("notFound");
  for (const item of members) {
    item.planGroupId = null;
    item.planLink = "refused";
  }
  return { groupId: input.groupId };
}

type ConnectedOutcome = "created" | "updated" | "duplicates" | "review";
export interface ConnectedLine {
  externalId: string;
  /** A refund or another credit; a payment of the invoice is a `settlement`. */
  credit: boolean;
  settlement?: boolean;
  provisional?: boolean;
  bankCategory?: string | null;
  details: z.infer<typeof createChargeSchema>["details"];
}

/** A connected statement line has a stable identity, including a retained local deletion. */
export function importConnectedCharge(
  state: CardsState,
  input: ConnectedLine & {
    cardId: string;
    /** Every id in the same answer: two of them that look alike are two real charges. */
    listed?: ReadonlySet<string>;
  },
  context: Pick<CommandContext, "newId">,
): ConnectedOutcome {
  const { cardId, externalId, details, listed } = input;
  const provisional = !!input.provisional;
  const card = state.cards.find((c) => c.id === cardId && !c.archived);
  if (!card) throw new ApplicationFailure("notFound");
  const existing = state.charges.find((c) => c.externalId === externalId);
  const marker = card.connectionImports?.find(
    (m) => m.externalId === externalId,
  );
  if (marker && !existing) return "review";
  /** The bank moves its own charge to the right invoice; a cycle the person chose stays. */
  const follow = (charge: Charge, mark: ConnectedChargeMark) => {
    if (mark.cycle !== undefined && charge.firstCycle === mark.cycle)
      charge.firstCycle = details.firstCycle;
    mark.cycle = details.firstCycle;
    mark.provisional = provisional;
  };
  /** The bank classified it anew, or for the first time here; a category the person chose stays. */
  const classify = (charge: Charge, mark: ConnectedChargeMark) => {
    const { bankCategory } = input;
    if (!bankCategory || mark.bankCategory === bankCategory) return false;
    mark.bankCategory = bankCategory;
    if (
      !details.categoryId ||
      charge.kind !== "purchase" ||
      charge.categoryId === details.categoryId ||
      charge.categoryId !== (mark.categoryId ?? null)
    )
      return false;
    charge.categoryId = details.categoryId;
    mark.categoryId = details.categoryId;
    return true;
  };
  if (existing) {
    if (existing.cardId !== cardId) return "review";
    const before = existing.firstCycle;
    if (marker) follow(existing, marker);
    const sorted = !!marker && classify(existing, marker);
    if (existing.amount !== details.amount || existing.date !== details.date)
      return "review";
    if (sorted || existing.firstCycle !== before) return "updated";
    return existing.firstCycle === details.firstCycle ? "duplicates" : "review";
  }
  const alike = state.charges.find(
    (c) =>
      c.cardId === cardId &&
      c.date === details.date &&
      c.amount === details.amount &&
      c.description === details.description &&
      !(c.externalId && listed?.has(c.externalId)),
  );
  if (alike) {
    // The bank may rename a charge when its invoice closes.
    const mark = card.connectionImports?.find((m) => m.chargeId === alike.id);
    if (!mark || !listed) return "review";
    alike.externalId = externalId;
    mark.externalId = externalId;
    follow(alike, mark);
    classify(alike, mark);
    return "updated";
  }
  if (state.charges.length >= 20000) throw new ApplicationFailure("capacity");
  const charge: Charge = {
    ...details,
    kind: input.credit || input.settlement ? "refund" : "purchase",
    ...(input.settlement ? { settlement: true as const } : {}),
    cardId,
    id: context.newId(),
    version: 0,
    requestId: null,
    externalId,
    planGroupId: null,
  };
  state.charges.push(charge);
  (card.connectionImports ??= []).push({
    externalId,
    chargeId: charge.id,
    cycle: details.firstCycle,
    categoryId: details.categoryId,
    ...(input.bankCategory ? { bankCategory: input.bankCategory } : {}),
    provisional,
  });
  return "created";
}

/**
 * A whole answer of the bank about one card, in one change. `settled` are payments that an account
 * here already shows, so the card does not repeat them. What the bank sent before its invoice closed
 * and no longer lists is withdrawn, unless the person worked on it.
 */
export function importConnectedStatement(
  state: CardsState,
  input: {
    cardId: string;
    lines: readonly ConnectedLine[];
    settled: readonly string[];
    listed: ReadonlySet<string>;
    complete: boolean;
    settledUntil: string | null;
  },
  context: Pick<CommandContext, "newId">,
): ConnectedOutcome[] {
  const { cardId, lines, listed } = input;
  const card = state.cards.find((c) => c.id === cardId && !c.archived);
  if (!card) throw new ApplicationFailure("notFound");
  const withdraw = (gone: (mark: ConnectedChargeMark) => boolean) => {
    const marks = (card.connectionImports ?? []).filter(gone);
    if (!marks.length) return;
    const ids = new Set(marks.map((mark) => mark.chargeId));
    state.charges = state.charges.filter((charge) => !ids.has(charge.id));
    card.connectionImports = card.connectionImports!.filter(
      (mark) => !marks.includes(mark),
    );
  };
  if (input.settledUntil && input.settledUntil > (card.settledUntil ?? ""))
    card.settledUntil = input.settledUntil;
  const settled = new Set(input.settled);
  withdraw((mark) => settled.has(mark.externalId));
  const out = lines.map((line) =>
    importConnectedCharge(state, { ...line, cardId, listed }, context),
  );
  if (input.complete && lines.length)
    withdraw((mark) => {
      if (!mark.provisional || listed.has(mark.externalId)) return false;
      const charge = state.charges.find((c) => c.id === mark.chargeId);
      return (
        !!charge &&
        charge.categoryId === (mark.categoryId ?? null) &&
        // An inferred group is not the person's work.
        (!charge.planGroupId || charge.planLink === "inferred") &&
        !state.charges.some((c) => c.refundOf === charge.id)
      );
    });
  inferInstallmentGroups(state.charges, cardId, context.newId);
  return out;
}

/** Idempotent by line fingerprint; returns fingerprint → charge for every accepted line. */
export function importCharges(
  state: CardsState,
  input: {
    cardId: string;
    lines: readonly {
      externalId: string;
      date: string;
      description: string;
      merchant: string;
      amount: string;
      credit: boolean;
      cycle: string;
      installments: number;
      installmentNumber: number | null;
    }[];
  },
  context: Pick<CommandContext, "newId">,
) {
  const { cardId, lines } = input;
  if (!state.cards.some((item) => item.id === cardId))
    throw new ApplicationFailure("notFound");
  const known = new Map(
    state.charges
      .filter((item) => item.externalId)
      .map((item) => [item.externalId!, item.id]),
  );
  const created = new Map<string, string>();
  for (const line of lines) {
    const previous = known.get(line.externalId);
    if (previous) {
      created.set(line.externalId, previous);
      continue;
    }
    if (state.charges.length >= 20000) throw new ApplicationFailure("capacity");
    const charge: Charge = {
      id: context.newId(),
      version: 0,
      cardId,
      // A credit in the statement has no known purchase yet; it can be associated later.
      kind: line.credit ? "refund" : "purchase",
      date: line.date,
      description: line.description,
      merchant: line.merchant,
      amount: line.amount,
      installments: line.credit ? 1 : line.installments,
      installmentNumber: line.credit ? null : line.installmentNumber,
      firstCycle: line.cycle,
      categoryId: null,
      refundOf: null,
      requestId: null,
      externalId: line.externalId,
      planGroupId: null,
    };
    state.charges.push(charge);
    created.set(line.externalId, charge.id);
  }
  inferInstallmentGroups(state.charges, cardId, context.newId);
  return created;
}
