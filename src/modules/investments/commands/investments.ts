import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import {
  price,
  type assetChangeSchema,
  type assetDetailsSchema,
  type declarationChangeSchema,
  type declarationDetailsSchema,
  type eventDetailsSchema,
  type incomeActionSchema,
  type incomeDetailsSchema,
  type manualQuoteDetailsSchema,
  type netWorthChangeSchema,
  type netWorthDetailsSchema,
  type operationDetailsSchema,
  type quoteChangeSchema,
} from "../contracts/validation";
import {
  positionsAt,
  unitPriceOf,
  type CorporateEvent,
  type Operation,
} from "../domain/performance";
import {
  declarationAt,
  qty,
  quoteSources,
  type Asset,
  type Declaration,
  type Income,
  type NetWorthItem,
  type Quote,
} from "../domain/portfolio";
import type { InvestmentsState } from "../domain/state";

type NewId = Pick<CommandContext, "newId">;
type Clocked = Pick<CommandContext, "newId" | "now">;
type Collection =
  | "investments.assets"
  | "investments.declarations"
  | "investments.quotes"
  | "investments.incomes"
  | "investments.netWorthItems"
  | "investments.operations";
const conflict = (collection: Collection, id: string) =>
  new ApplicationFailure("conflict", { collection, id });

/**
 * What happened to the manual quote an operation asked for. "kept" means the day already had a
 * quote: it stays as it was, and the screen says so instead of replacing it.
 */
export type OperationQuoteOutcome =
  | { outcome: "recorded"; date: string; price: string }
  | {
      outcome: "kept";
      date: string;
      existing: { price: string; nature: Quote["nature"]; source: string };
    };

/** Unit price as stored: typed, or derived from the traded total by the quantity alone. */
export function priced<
  T extends {
    unitPrice: string | null;
    grossTotal: string | null;
    quantity: string;
  },
>(details: T) {
  if (details.grossTotal === null)
    return { ...details, unitPrice: details.unitPrice! };
  // A total too small for its quantity would round to a zero or unstorable price.
  const unit = price.safeParse(
    unitPriceOf(details.grossTotal, details.quantity),
  );
  if (!unit.success) throw new ApplicationFailure("invalid");
  return { ...details, unitPrice: unit.data };
}

// ---- assets ----

export function createAsset(
  state: InvestmentsState,
  input: {
    details: z.infer<typeof assetDetailsSchema>;
    connectionReference?: string;
  },
  context: NewId,
): Asset {
  const { details, connectionReference } = input;
  if (connectionReference) {
    const existing = state.assets.find(
      (a) => a.connectionReference === connectionReference,
    );
    if (existing) return existing;
  }
  if (state.assets.length >= 500) throw new ApplicationFailure("capacity");
  if (
    details.ticker &&
    state.assets.some((a) => !a.archived && a.ticker === details.ticker)
  )
    throw new ApplicationFailure("conflict");
  const asset: Asset = {
    ...details,
    ...(connectionReference ? { connectionReference } : {}),
    id: context.newId(),
    version: 0,
    archived: false,
  };
  state.assets.push(asset);
  return asset;
}

export function changeAsset(
  state: InvestmentsState,
  input: { id: string; change: z.infer<typeof assetChangeSchema> },
): Asset {
  const { id, change } = input;
  const asset = state.assets.find((item) => item.id === id);
  if (!asset) throw new ApplicationFailure("notFound");
  if (asset.version !== change.version)
    throw conflict("investments.assets", id);
  if (change.action === "edit") {
    if (
      change.details.ticker &&
      state.assets.some(
        (a) => a.id !== id && !a.archived && a.ticker === change.details.ticker,
      )
    )
      throw new ApplicationFailure("conflict");
    Object.assign(asset, change.details);
  } else asset.archived = change.archived;
  return asset;
}

// ---- position declarations ----

/** Declaring the same position for the same day again is a revision, never a second photo. */
export function declarePosition(
  state: InvestmentsState,
  details: z.infer<typeof declarationDetailsSchema>,
  context: Clocked,
) {
  const asset = state.assets.find((a) => a.id === details.assetId);
  if (!asset || asset.archived) throw new ApplicationFailure("notFound");
  const same = state.declarations.find(
    (d) =>
      d.accountId === details.accountId &&
      d.assetId === details.assetId &&
      d.effectiveDate === details.effectiveDate,
  );
  if (same) throw new ApplicationFailure("conflict");
  const previous = state.declarations
    .filter(
      (d) =>
        d.accountId === details.accountId &&
        d.assetId === details.assetId &&
        d.effectiveDate < details.effectiveDate,
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
  // The same quantity again creates no operation: the position is unchanged.
  if (
    previous &&
    qty(previous.quantity).eq(details.quantity) &&
    previous.costTotal === details.costTotal
  )
    return { declaration: previous, unchanged: true as const };
  if (state.declarations.length >= 5000)
    throw new ApplicationFailure("capacity");
  const declaration: Declaration = {
    ...details,
    id: context.newId(),
    version: 0,
    registeredAt: context.now,
    history: [],
  };
  state.declarations.push(declaration);
  return { declaration, unchanged: false as const };
}

/** Provider position is a dated declaration, never a fabricated buy or zero balance. */
export function importConnectedPosition(
  state: InvestmentsState,
  input: {
    details: z.infer<typeof declarationDetailsSchema>;
    externalId: string;
  },
  context: Clocked,
): "created" | "updated" | "duplicates" | "review" {
  const { details, externalId } = input;
  if (!state.assets.some((a) => a.id === details.assetId && !a.archived))
    throw new ApplicationFailure("notFound");
  const existing = state.declarations.find((d) => d.externalId === externalId);
  if (existing) {
    if (
      existing.accountId !== details.accountId ||
      existing.assetId !== details.assetId ||
      existing.history.length
    )
      return "review";
    if (existing.quantity === details.quantity) return "duplicates";
    // The same source, later on the same day: nobody else touched this statement.
    existing.quantity = details.quantity;
    existing.registeredAt = context.now;
    return "updated";
  }
  // Nothing new since the last statement: repeating it every day would only add rows.
  const last = declarationAt(
    state.declarations,
    details.accountId,
    details.assetId,
    details.effectiveDate,
  );
  if (
    last?.externalId &&
    last.quantity === details.quantity &&
    !state.operations.some(
      (o) =>
        o.assetId === details.assetId &&
        o.accountId === details.accountId &&
        o.date > last.effectiveDate,
    )
  )
    return "duplicates";
  if (
    state.declarations.some(
      (d) =>
        d.accountId === details.accountId &&
        d.assetId === details.assetId &&
        d.effectiveDate === details.effectiveDate,
    )
  )
    return "review";
  if (state.declarations.length >= 5000)
    throw new ApplicationFailure("capacity");
  state.declarations.push({
    ...details,
    id: context.newId(),
    version: 0,
    externalId,
    registeredAt: context.now,
    history: [],
  });
  return "created";
}

/** Value a connected institution gives the asset on a day; any other quote of that day prevails. */
export function importConnectedQuote(
  state: InvestmentsState,
  input: { assetId: string; date: string; price: string },
  context: NewId,
): "created" | "updated" | "duplicates" {
  const quote = state.quotes.find(
    (q) => q.assetId === input.assetId && q.date === input.date,
  );
  if (!quote) {
    addQuote(
      state,
      { ...input, nature: "manual", source: quoteSources.connection },
      context,
    );
    return "created";
  }
  if (
    quote.source !== quoteSources.connection ||
    qty(quote.price).eq(input.price)
  )
    return "duplicates";
  quote.price = input.price;
  return "updated";
}

/** The previous version stays in the audit trail and dependent incomes are flagged by view. */
export function reviseDeclaration(
  state: InvestmentsState,
  input: { id: string } & z.infer<typeof declarationChangeSchema>,
  context: Pick<CommandContext, "now">,
) {
  const { id, version, details } = input;
  const found = state.declarations.find((d) => d.id === id);
  if (!found) throw new ApplicationFailure("notFound");
  if (found.version !== version) throw conflict("investments.declarations", id);
  if (
    details.assetId !== found.assetId ||
    details.accountId !== found.accountId
  )
    throw new ApplicationFailure("invalid");
  if (
    state.declarations.some(
      (d) =>
        d.id !== id &&
        d.accountId === details.accountId &&
        d.assetId === details.assetId &&
        d.effectiveDate === details.effectiveDate,
    )
  )
    throw new ApplicationFailure("conflict");
  found.history.push({
    accountId: found.accountId,
    assetId: found.assetId,
    effectiveDate: found.effectiveDate,
    quantity: found.quantity,
    costTotal: found.costTotal,
    cause: found.cause,
    note: found.note,
    version: found.version,
    registeredAt: found.registeredAt,
  });
  Object.assign(found, details, { registeredAt: context.now });
  return found;
}

// ---- quotes ----

export function addQuote(
  state: InvestmentsState,
  input: z.infer<typeof manualQuoteDetailsSchema>,
  context: NewId,
): Quote {
  if (!state.assets.some((a) => a.id === input.assetId))
    throw new ApplicationFailure("notFound");
  if (
    state.quotes.some(
      (q) => q.assetId === input.assetId && q.date === input.date,
    )
  )
    throw new ApplicationFailure("conflict");
  if (state.quotes.length >= 20000) throw new ApplicationFailure("capacity");
  const quote: Quote = { ...input, id: context.newId(), version: 0 };
  state.quotes.push(quote);
  return quote;
}

/**
 * "delayed" belongs to the recorded market price: changing its day or price makes it the
 * person's own figure, which must then say so with another nature.
 */
export function reviseQuote(
  state: InvestmentsState,
  input: { id: string } & z.infer<typeof quoteChangeSchema>,
): Quote {
  const { id, version, details } = input;
  const quote = state.quotes.find((q) => q.id === id);
  if (!quote) throw new ApplicationFailure("notFound");
  if (quote.version !== version) throw conflict("investments.quotes", id);
  if (details.assetId !== quote.assetId)
    throw new ApplicationFailure("invalid");
  if (
    details.nature === "delayed" &&
    (quote.nature !== "delayed" ||
      quote.date !== details.date ||
      !qty(quote.price).eq(details.price))
  )
    throw new ApplicationFailure("invalid");
  if (
    state.quotes.some(
      (q) =>
        q.id !== id && q.assetId === quote.assetId && q.date === details.date,
    )
  )
    throw new ApplicationFailure("conflict");
  Object.assign(quote, details);
  return quote;
}

// ---- income events ----

export function addIncome(
  state: InvestmentsState,
  input: z.infer<typeof incomeDetailsSchema>,
  context: NewId,
): Income {
  if (!state.assets.some((a) => a.id === input.assetId))
    throw new ApplicationFailure("notFound");
  if (state.incomes.length >= 5000) throw new ApplicationFailure("capacity");
  const income: Income = {
    ...input,
    id: context.newId(),
    version: 0,
    ledgerEntryId: null,
  };
  state.incomes.push(income);
  return income;
}

/** One credit realizes one event: it is never linked twice and never becomes new income. */
export function changeIncome(
  state: InvestmentsState,
  input: {
    id: string;
    change: z.infer<typeof incomeActionSchema>;
    entry?: { kind: string; status: string };
  },
): Income {
  const { id, change, entry } = input;
  const income = state.incomes.find((i) => i.id === id);
  if (!income) throw new ApplicationFailure("notFound");
  if (income.version !== change.version)
    throw conflict("investments.incomes", id);
  if (change.action === "edit") {
    if (change.details.assetId !== income.assetId)
      throw new ApplicationFailure("invalid");
    Object.assign(income, change.details);
  } else if (change.action === "link") {
    if (
      !entry ||
      entry.kind !== "income" ||
      entry.status !== "posted" ||
      state.incomes.some(
        (i) => i.id !== id && i.ledgerEntryId === change.entryId,
      )
    )
      throw new ApplicationFailure("conflict");
    income.ledgerEntryId = change.entryId;
    income.status = "received";
  } else income.ledgerEntryId = null;
  return income;
}

// ---- net worth items ----

export function createNetWorthItem(
  state: InvestmentsState,
  input: z.infer<typeof netWorthDetailsSchema>,
  context: NewId,
): NetWorthItem {
  if (state.items.length >= 500) throw new ApplicationFailure("capacity");
  const item: NetWorthItem = {
    ...input,
    id: context.newId(),
    version: 0,
    archived: false,
    history: [],
  };
  state.items.push(item);
  return item;
}

/** A new valuation keeps the previous one in the item's history. */
export function changeNetWorthItem(
  state: InvestmentsState,
  input: { id: string; change: z.infer<typeof netWorthChangeSchema> },
  context: Pick<CommandContext, "now">,
): NetWorthItem {
  const { id, change } = input;
  const item = state.items.find((i) => i.id === id);
  if (!item) throw new ApplicationFailure("notFound");
  if (item.version !== change.version)
    throw conflict("investments.netWorthItems", id);
  if (change.action === "edit") {
    if (change.details.side !== item.side)
      throw new ApplicationFailure("invalid");
    if (
      change.details.value !== item.value ||
      change.details.valueDate !== item.valueDate
    )
      item.history.push({
        date: item.valueDate,
        value: item.value,
        recordedAt: context.now,
      });
    Object.assign(item, change.details);
  } else item.archived = change.archived;
  return item;
}

// ---- operations ----

/** Every date with a sale must keep the position non-negative after it. */
function quantityAfter(
  state: InvestmentsState,
  operations: readonly Operation[],
  accountId: string,
  assetId: string,
) {
  const days = operations
    .filter((o) => o.accountId === accountId && o.assetId === assetId)
    .map((o) => o.date);
  return days.every((day) => {
    const found = positionsAt(
      state.declarations,
      operations,
      state.events,
      day,
    ).declarations.find(
      (d) => d.accountId === accountId && d.assetId === assetId,
    );
    return !found || !qty(found.quantity).isNegative();
  });
}

/** An operation that never leaves a position negative, including the one an edit moved from. */
function applyOperation(
  state: InvestmentsState,
  details: Omit<Operation, "id" | "version">,
  newId: () => string,
  replaceId?: string,
) {
  if (!state.assets.some((asset) => asset.id === details.assetId))
    throw new ApplicationFailure("notFound");
  const operation: Operation = {
    ...details,
    id: replaceId ?? newId(),
    version: 0,
  };
  const next = [
    ...state.operations.filter((item) => item.id !== replaceId),
    operation,
  ];
  if (!quantityAfter(state, next, details.accountId, details.assetId))
    throw new ApplicationFailure("invalid");
  const previous = state.operations.find((item) => item.id === replaceId);
  if (
    previous &&
    !quantityAfter(state, next, previous.accountId, previous.assetId)
  )
    throw new ApplicationFailure("invalid");
  return operation;
}

function eventsKeepPositions(
  state: InvestmentsState,
  events: CorporateEvent[],
  assetId: string,
) {
  const accounts = new Set(
    state.operations
      .filter((item) => item.assetId === assetId)
      .map((item) => item.accountId),
  );
  return [...accounts].every((accountId) =>
    quantityAfter({ ...state, events }, state.operations, accountId, assetId),
  );
}

/**
 * The price the person typed for an operation, as their manual quote for its day. A day that
 * already has a quote keeps it untouched; the outcome tells the screen which one happened.
 */
function operationQuote(
  state: InvestmentsState,
  operation: Operation,
  newId: () => string,
): OperationQuoteOutcome {
  const existing = state.quotes.find(
    (q) => q.assetId === operation.assetId && q.date === operation.date,
  );
  if (existing)
    return {
      outcome: "kept",
      date: operation.date,
      existing: {
        price: existing.price,
        nature: existing.nature,
        source: existing.source,
      },
    };
  if (state.quotes.length >= 20000) throw new ApplicationFailure("capacity");
  state.quotes.push({
    id: newId(),
    version: 0,
    assetId: operation.assetId,
    date: operation.date,
    price: operation.unitPrice,
    nature: "manual",
    source: quoteSources.operation,
  });
  return {
    outcome: "recorded",
    date: operation.date,
    price: operation.unitPrice,
  };
}

type OperationInput = z.infer<typeof operationDetailsSchema>;

/** Validated provider operation; unknown fees/quantities are kept in review by the caller. */
export function importConnectedOperation(
  state: InvestmentsState,
  input: { details: OperationInput; externalId: string },
  context: NewId,
): "created" | "duplicates" | "review" {
  const { details: parsed, externalId } = input;
  const asset = state.assets.find(
    (a) => a.id === parsed.assetId && !a.archived,
  );
  if (!asset) throw new ApplicationFailure("notFound");
  const existing = state.operations.find((o) => o.externalId === externalId);
  if (existing)
    return existing.quantity === parsed.quantity &&
      existing.unitPrice === parsed.unitPrice &&
      existing.costs === parsed.costs &&
      existing.date === parsed.date
      ? "duplicates"
      : "review";
  if (asset.connectionOperations?.some((o) => o.externalId === externalId))
    return "review";
  if (state.operations.length >= 10000)
    throw new ApplicationFailure("capacity");
  const { recordQuote, ...details } = parsed;
  void recordQuote;
  const operation = applyOperation(
    state,
    { ...priced(details), source: "import", externalId },
    context.newId,
  );
  state.operations.push(operation);
  (asset.connectionOperations ??= []).push({
    externalId,
    operationId: operation.id,
  });
  return "created";
}

export function addOperation(
  state: InvestmentsState,
  input: OperationInput,
  context: NewId,
  id?: string,
) {
  const { recordQuote, ...details } = input;
  if (state.operations.length >= 10000)
    throw new ApplicationFailure("capacity");
  const operation = applyOperation(
    state,
    { ...priced(details), source: "manual" },
    () => id ?? context.newId(),
  );
  state.operations.push(operation);
  return {
    operation,
    quote: recordQuote ? operationQuote(state, operation, context.newId) : null,
  };
}

export function changeOperation(
  state: InvestmentsState,
  input: { id: string; version: number; details: OperationInput },
  context: NewId,
) {
  const { id, version } = input;
  const current = state.operations.find((item) => item.id === id);
  if (!current) throw new ApplicationFailure("notFound");
  if (current.version !== version) throw conflict("investments.operations", id);
  const { recordQuote, ...details } = input.details;
  const next = applyOperation(
    state,
    { ...priced(details), source: current.source },
    context.newId,
    id,
  );
  Object.assign(current, next, { version: current.version });
  return {
    operation: current,
    quote: recordQuote ? operationQuote(state, current, context.newId) : null,
  };
}

export function removeOperation(
  state: InvestmentsState,
  input: { id: string },
) {
  const current = state.operations.find((item) => item.id === input.id);
  if (!current) throw new ApplicationFailure("notFound");
  const next = state.operations.filter((item) => item.id !== input.id);
  if (!quantityAfter(state, next, current.accountId, current.assetId))
    throw new ApplicationFailure("conflict");
  state.operations = next;
  return { id: input.id };
}

/** Applies the new lines of a broker file once each, by their external id. */
export function importOperations(
  state: InvestmentsState,
  input: {
    accountId: string;
    rows: readonly {
      status: string;
      externalId: string;
      assetId?: string | null;
      type?: Operation["type"] | null;
      date?: string | null;
      quantity?: string | null;
      price?: string | null;
      costs?: string | null;
    }[];
  },
  context: NewId,
) {
  let imported = 0;
  for (const row of input.rows) {
    if (row.status !== "new") continue;
    if (state.operations.some((o) => o.externalId === row.externalId)) continue;
    const operation = applyOperation(
      state,
      {
        assetId: row.assetId!,
        accountId: input.accountId,
        type: row.type!,
        date: row.date!,
        quantity: row.quantity!,
        unitPrice: row.price!,
        costs: row.costs!,
        note: "",
        source: "import",
        externalId: row.externalId,
      },
      context.newId,
    );
    state.operations.push(operation);
    imported += 1;
  }
  return imported;
}

// ---- corporate events ----

/** An event never leaves an existing sale without the units it needed. */
export function addEvent(
  state: InvestmentsState,
  input: z.infer<typeof eventDetailsSchema>,
  context: NewId,
): CorporateEvent {
  if (!state.assets.some((asset) => asset.id === input.assetId))
    throw new ApplicationFailure("notFound");
  if (state.events.length >= 2000) throw new ApplicationFailure("capacity");
  const event: CorporateEvent = { ...input, id: context.newId(), version: 0 };
  if (!eventsKeepPositions(state, [...state.events, event], event.assetId))
    throw new ApplicationFailure("conflict");
  state.events.push(event);
  return event;
}

/** A later sale may depend on the units this event created. */
export function removeEvent(state: InvestmentsState, input: { id: string }) {
  const event = state.events.find((item) => item.id === input.id);
  if (!event) throw new ApplicationFailure("notFound");
  const next = state.events.filter((item) => item.id !== input.id);
  if (!eventsKeepPositions(state, next, event.assetId))
    throw new ApplicationFailure("conflict");
  state.events = next;
  return { id: input.id };
}

// ---- market quotes ----

/**
 * Records the market prices looked up for each asset as its quote of that day. A day that already
 * has a quote keeps it: the person's figure wins and is never overwritten.
 */
export function recordMarketQuotes<F>(
  state: InvestmentsState,
  input: {
    looked: readonly {
      assetId: string;
      status: "found" | "not-found" | "unavailable";
      failure: F | null;
      /** The price as one of this asset's quotes; null when it cannot be one. */
      candidate: Omit<Quote, "id" | "version"> | null;
    }[];
  },
  context: NewId,
) {
  return input.looked.map(({ assetId, status, failure, candidate }) => {
    if (status !== "found")
      return {
        assetId,
        outcome:
          status === "not-found"
            ? ("not-found" as const)
            : ("unavailable" as const),
        date: null,
        failure: status === "unavailable" ? failure : null,
      };
    if (!candidate)
      return {
        assetId,
        outcome: "unavailable" as const,
        date: null,
        failure: "invalid-response" as const,
      };
    if (!state.assets.some((a) => a.id === assetId))
      throw new ApplicationFailure("notFound");
    if (
      state.quotes.some(
        (q) => q.assetId === assetId && q.date === candidate.date,
      )
    )
      return {
        assetId,
        outcome: "kept" as const,
        date: candidate.date,
        failure: null,
      };
    if (state.quotes.length >= 20000) throw new ApplicationFailure("capacity");
    state.quotes.push({ ...candidate, id: context.newId(), version: 0 });
    return {
      assetId,
      outcome: "recorded" as const,
      date: candidate.date,
      failure: null,
    };
  });
}
