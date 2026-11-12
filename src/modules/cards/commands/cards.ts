import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { structurallyEqual } from "@/modules/common/domain/structural-equal";
import type { CommandContext } from "@/modules/sync/contracts/command";
import { Money } from "@/modules/transactions/domain/ledger";
import type {
  cardChangeSchema,
  chargeEditSchema,
  createChargeSchema,
  obligationSchema,
} from "../contracts/validation";
import {
  chargeAmountProblem,
  currentCycle,
  refundedOf,
  withNewTerms,
  type Card,
  type CardDetails,
  type CardsState,
  type Charge,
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

/** Links are inferred and identified as such; undoing one restores isolated records. */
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
  for (const item of charges) item.planGroupId = groupId;
  return { groupId, chargeIds: charges.map((item) => item.id) };
}

export function unlinkInstallments(
  state: CardsState,
  input: { cardId: string; groupId: string },
) {
  const members = state.charges.filter(
    (item) =>
      item.planGroupId === input.groupId && item.cardId === input.cardId,
  );
  if (!members.length) throw new ApplicationFailure("notFound");
  for (const item of members) item.planGroupId = null;
  return { groupId: input.groupId };
}

/** A connected statement line has a stable identity, including a retained local deletion. */
export function importConnectedCharge(
  state: CardsState,
  input: {
    cardId: string;
    externalId: string;
    credit: boolean;
    details: z.infer<typeof createChargeSchema>["details"];
  },
  context: Pick<CommandContext, "newId">,
): "created" | "updated" | "duplicates" | "review" {
  const { cardId, externalId, details } = input;
  const card = state.cards.find((c) => c.id === cardId && !c.archived);
  if (!card) throw new ApplicationFailure("notFound");
  const existing = state.charges.find((c) => c.externalId === externalId);
  const marker = card.connectionImports?.find(
    (m) => m.externalId === externalId,
  );
  if (marker && !existing) return "review";
  if (existing) {
    if (existing.cardId !== cardId) return "review";
    return existing.amount === details.amount &&
      existing.date === details.date &&
      existing.firstCycle === details.firstCycle
      ? "duplicates"
      : "review";
  }
  if (
    state.charges.some(
      (c) =>
        c.cardId === cardId &&
        c.date === details.date &&
        c.amount === details.amount &&
        c.description === details.description,
    )
  )
    return "review";
  if (state.charges.length >= 20000) throw new ApplicationFailure("capacity");
  const charge: Charge = {
    ...details,
    kind: input.credit ? "refund" : "purchase",
    cardId,
    id: context.newId(),
    version: 0,
    requestId: null,
    externalId,
    planGroupId: null,
  };
  state.charges.push(charge);
  (card.connectionImports ??= []).push({ externalId, chargeId: charge.id });
  return "created";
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
  return created;
}
