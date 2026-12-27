import {
  formerShopping,
  starterLabels,
  starterLocales,
  type StarterLocale,
} from "../domain/starter-labels";
import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { FxRate } from "@/modules/currencies/domain/fx";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type {
  batchApplySchema,
  batchPreviewSchema,
  labelSchema,
  rateSchema,
  ruleSchema,
  viewSchema,
} from "../contracts/validation";
import {
  Money,
  applyRule,
  detailsOf,
  matchingRule,
  normalized,
  presentEntry,
  type Entry,
  type EntryDetails,
  type EntrySplit,
  type Label,
  type LedgerState,
  type RemovedEntry,
  type Rule,
  type SavedView,
  sameText,
  type PaymentMethod,
} from "../domain/ledger";
import {
  categoryIconsInUse,
  defaultLabelIcon,
  suggestedLabelIcon,
  type LabelIconKey,
} from "../domain/label-icon";

/** Entries a tenant can hold while every read still loads them; imports need real history. */
export const entryCapacity = 20000;

const labelCapacity = 200;

/** Refuses one more entry past the limit, also when only some entries were loaded. */
export function checkEntryRoom(state: LedgerState) {
  if ((state.entryCount?.() ?? state.entries.length) >= entryCapacity)
    throw new ApplicationFailure("capacity");
}

type Context = Pick<CommandContext, "now" | "newId">;
type CardPayment = { cardId: string; cycle: string; invoiceTotal: string };

/** Categories, tags and split categories must exist in the tenant's labels. */
export function checkReferences(state: LedgerState, details: EntryDetails) {
  const has = (id: string, type: Label["type"]) =>
    state.labels.some((item) => item.id === id && item.type === type);
  if (details.categoryId && !has(details.categoryId, "category"))
    throw new ApplicationFailure("notFound");
  if (details.tagIds.some((id) => !has(id, "tag")))
    throw new ApplicationFailure("notFound");
  for (const part of details.splits ?? [])
    if (part.categoryId && !has(part.categoryId, "category"))
      throw new ApplicationFailure("notFound");
}
/** Parts get a stable id; validation guarantees they add up to the amount. */
export function withSplitIds<T extends EntryDetails>(
  details: T,
  newId: () => string,
): T {
  if (!details.splits) return details;
  return {
    ...details,
    splits: details.splits.map((part): EntrySplit => ({
      ...part,
      id: part.id ?? newId(),
    })),
  };
}
/** Manual choices always win: a rule only fills what the user left empty. */
export function applyRules<T extends EntryDetails>(
  state: LedgerState,
  details: T,
) {
  const rule = matchingRule(state.rules, details);
  return rule
    ? { details: applyRule(rule, details) as T, ruleId: rule.id }
    : { details, ruleId: null };
}
/** A new revision of the entry, keeping the previous ones in its history. */
export function revise(entry: Entry, recordedAt: string) {
  entry.version += 1;
  entry.history.push({
    version: entry.version,
    recordedAt,
    details: structuredClone(detailsOf(entry)),
  });
}

const entrySubject = (id: string) =>
  ({ collection: "ledger.entries", id }) as const;

// ---- labels ----

export function saveLabel(
  state: LedgerState,
  input: {
    id?: string;
    version?: number;
    data: z.infer<typeof labelSchema>;
  },
  context: Context,
): Label {
  const { id, version, data } = input;
  const previous = id ? state.labels.find((item) => item.id === id) : undefined;
  if (id && !previous) throw new ApplicationFailure("notFound");
  if (previous && previous.version !== version)
    throw new ApplicationFailure("conflict", {
      collection: "ledger.labels",
      id: previous.id,
    });
  if (previous && previous.type !== data.type)
    throw new ApplicationFailure("invalid");
  if (
    state.labels.some(
      (item) =>
        item.id !== id &&
        item.type === data.type &&
        item.name.toLowerCase() === data.name.toLowerCase(),
    )
  )
    throw new ApplicationFailure("conflict");
  let parent = data.parentId;
  const seen = new Set(id ? [id] : []);
  while (parent) {
    if (seen.has(parent)) throw new ApplicationFailure("invalid");
    seen.add(parent);
    const label = state.labels.find(
      (item) => item.id === parent && item.type === "category",
    );
    if (!label) throw new ApplicationFailure("notFound");
    parent = label.parentId;
  }
  if (!id && state.labels.length >= labelCapacity)
    throw new ApplicationFailure("capacity");
  const label: Label = {
    ...data,
    icon:
      data.icon ??
      previous?.icon ??
      (data.type === "category"
        ? suggestedLabelIcon(data.name, categoryIconsInUse(state.labels))
        : null) ??
      defaultLabelIcon(data.type),
    id: id ?? context.newId(),
    version: (previous?.version ?? 0) + 1,
  };
  state.labels = [...state.labels.filter((item) => item.id !== id), label];
  return label;
}

/** Adds the ready-made categories the person does not have yet; repeating it adds nothing. */
export function addStarterLabels(
  state: LedgerState,
  locale: StarterLocale,
  context: Context,
): Label[] {
  const taken = new Set(
    state.labels
      .filter((label) => label.type === "category")
      .map((label) => label.name.toLowerCase()),
  );
  const set = starterLabels(locale);
  const groupOf = (icon: LabelIconKey | null) => {
    const name = set.find((item) => item.icon === icon)?.name.toLowerCase();
    return (
      state.labels.find(
        (label) =>
          label.type === "category" && label.name.toLowerCase() === name,
      )?.id ?? null
    );
  };
  return set
    .filter(({ name }) => !taken.has(name.toLowerCase()))
    .map(({ name, icon, parent }) =>
      saveLabel(
        state,
        {
          data: { name, icon, type: "category", parentId: groupOf(parent) },
        },
        context,
      ),
    );
}

/**
 * Someone who got the ready-made set when it had no subcategories gets them once: the old group of
 * purchases takes its new name, which is also what tells that this was already done.
 */
function completeStarterLabels(state: LedgerState, context: Context) {
  const categories = state.labels.filter(({ type }) => type === "category");
  for (const locale of starterLocales) {
    const former = categories.find(
      ({ name }) => name === formerShopping[locale],
    );
    const shopping = starterLabels(locale).find(
      ({ icon }) => icon === "shopping",
    )!;
    if (
      !former ||
      categories.some(
        ({ name }) => normalized(name) === normalized(shopping.name),
      ) ||
      state.labels.length + starterLabels(locale).length > labelCapacity
    )
      continue;
    saveLabel(
      state,
      {
        id: former.id,
        version: former.version,
        data: {
          name: shopping.name,
          type: "category",
          parentId: former.parentId,
          // Clothes are now inside it, with this icon.
          icon: former.icon === "clothing" ? shopping.icon : former.icon,
        },
      },
      context,
    );
    addStarterLabels(state, locale, context);
  }
}

/**
 * Category of each ready-made subject, by the name it was created with. Someone with no category yet
 * gets the ready-made set, so what a bank sends arrives already sorted. A subject whose category the
 * person removed or renamed goes to its group.
 */
export function categoriesForImport(
  state: LedgerState,
  context: Context,
): Partial<Record<LabelIconKey, string>> {
  if (!state.labels.some((label) => label.type === "category"))
    addStarterLabels(state, "pt-BR", context);
  else completeStarterLabels(state, context);
  const byName = new Map(
    state.labels
      .filter((label) => label.type === "category")
      .map((label) => [normalized(label.name), label.id]),
  );
  const out: Partial<Record<LabelIconKey, string>> = {};
  for (const locale of starterLocales)
    for (const { name, icon } of starterLabels(locale)) {
      const id = byName.get(normalized(name));
      if (id) out[icon] ??= id;
    }
  for (const { icon, parent } of starterLabels("pt-BR")) {
    const group = parent && out[parent];
    if (group) out[icon] ??= group;
  }
  return out;
}

/** Removes a label, moving its records, children and rules to the replacement (or to none). */
export function removeLabel(
  state: LedgerState,
  input: { id: string; version: number; replacementId: string | null },
  context: Pick<CommandContext, "now">,
) {
  const { id, version, replacementId } = input;
  const label = state.labels.find((item) => item.id === id);
  if (!label) throw new ApplicationFailure("notFound");
  if (label.version !== version)
    throw new ApplicationFailure("conflict", {
      collection: "ledger.labels",
      id,
    });
  if (replacementId) {
    if (replacementId === id) throw new ApplicationFailure("invalid");
    const target = state.labels.find((item) => item.id === replacementId);
    if (!target || target.type !== label.type)
      throw new ApplicationFailure("notFound");
  }
  const using = state.entries.filter((entry) =>
    label.type === "tag"
      ? entry.tagIds.includes(id)
      : entry.categoryId === id ||
        (entry.splits ?? []).some((part) => part.categoryId === id),
  );
  for (const entry of using) {
    if (label.type === "tag")
      entry.tagIds = [
        ...new Set(
          entry.tagIds.flatMap((tag) =>
            tag === id ? (replacementId ? [replacementId] : []) : [tag],
          ),
        ),
      ];
    else {
      if (entry.categoryId === id) entry.categoryId = replacementId;
      for (const part of entry.splits ?? [])
        if (part.categoryId === id) part.categoryId = replacementId;
    }
    revise(entry, context.now);
  }
  for (const child of state.labels)
    if (child.parentId === id) child.parentId = label.parentId;
  for (const rule of state.rules) {
    if (rule.setCategoryId === id) rule.setCategoryId = replacementId;
    rule.addTagIds = rule.addTagIds.filter((tag) => tag !== id);
  }
  state.labels = state.labels.filter((item) => item.id !== id);
  return { id, affected: using.length };
}

// ---- entries ----

/** Imports one record of a connected account, preserving every manual revision. */
export function importConnectedEntry(
  state: LedgerState,
  input: {
    tenantId: string;
    requestId: string;
    externalId: string;
    connectionId: string;
    resourceId: string;
    institutionId: string;
    consultedAt: string;
    details: EntryDetails;
    /** From the bank's own classification: used only where the person's rules say nothing. */
    suggestedCategoryId?: string | null;
    /** The code behind that suggestion, kept to tell who chose the category. */
    bankCategory?: string | null;
    /** The bank's own text, when `details` carries a clearer description. */
    statement?: string;
    method?: PaymentMethod | null;
  },
  context: Context,
): "created" | "updated" | "duplicates" | "review" {
  const request = state.requests[input.requestId];
  const original = {
    ...structuredClone(input.details),
    description: input.statement ?? input.details.description,
  };
  const existing = state.entries.find(
    (e) => e.origin.externalId === input.externalId,
  );
  if (
    !existing &&
    state.entries.some(
      (e) => e.mergedEnd?.origin.externalId === input.externalId,
    )
  )
    return "duplicates"; // The other end of an own transfer.
  if (request && !existing) return "review"; // A local deletion must never be resurrected.
  if (existing) {
    if (existing.accountId !== input.details.accountId) return "review";
    const before = existing.origin.original;
    if (existing.ruleExempt || existing.reconciliationId) {
      return before.amount === input.details.amount &&
        before.status === input.details.status
        ? "duplicates"
        : "review";
    }
    let changed = false;
    for (const key of ["amount", "date", "status"] as const) {
      if (
        existing[key] === before[key] &&
        existing[key] !== input.details[key]
      ) {
        Object.assign(existing, { [key]: input.details[key] });
        changed = true;
      }
    }
    // The bank classified it anew, or for the first time here: only what nobody touched follows.
    const { bankCategory, suggestedCategoryId } = input;
    if (bankCategory && existing.origin.bankCategory !== bankCategory) {
      existing.origin.bankCategory = bankCategory;
      if (
        suggestedCategoryId &&
        suggestedCategoryId !== existing.categoryId &&
        !existing.ruleId &&
        !existing.splits?.length &&
        existing.kind === input.details.kind &&
        existing.history.every(
          ({ details }) => details.categoryId === existing.categoryId,
        )
      ) {
        existing.categoryId = suggestedCategoryId;
        changed = true;
      }
    }
    if (!changed) return "duplicates";
    existing.origin.original = original;
    existing.origin.consultedAt = input.consultedAt;
    existing.version += 1;
    existing.history.push({
      version: existing.version,
      recordedAt: context.now,
      details: structuredClone(detailsOf(existing)),
    });
    return "updated";
  }
  // A possible manual/file duplicate needs a decision; do not merge by amount alone. Lines of the
  // same connected account have their own ids: equal ones are distinct movements.
  if (
    state.entries.some(
      (e) =>
        !(
          e.origin.connectionId === input.connectionId &&
          e.origin.resourceId === input.resourceId
        ) &&
        e.accountId === input.details.accountId &&
        e.date === input.details.date &&
        e.amount === input.details.amount &&
        sameText(e, input.details.description, input.statement),
    )
  )
    return "review";
  checkEntryRoom(state);
  const ruled = applyRules(state, input.details);
  const { ruleId } = ruled;
  const details = {
    ...ruled.details,
    categoryId: ruled.details.categoryId ?? input.suggestedCategoryId ?? null,
  };
  checkReferences(state, details);
  const recordedAt = context.now;
  const entry: Entry = {
    ...details,
    id: context.newId(),
    tenantId: input.tenantId,
    version: 1,
    ruleId,
    origin: {
      type: "import",
      recordedAt,
      original,
      ...(input.method ? { method: input.method } : {}),
      ...(input.bankCategory ? { bankCategory: input.bankCategory } : {}),
      externalId: input.externalId,
      connectionId: input.connectionId,
      resourceId: input.resourceId,
      institutionId: input.institutionId,
      consultedAt: input.consultedAt,
    },
    history: [{ version: 1, recordedAt, details: structuredClone(details) }],
  };
  state.entries.push(entry);
  state.requests[input.requestId] = {
    entryId: entry.id,
    fingerprint: input.externalId,
  };
  return "created";
}

const daysApart = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) /
  86_400_000;

/**
 * Joins the two ends of a transfer that the banks themselves say is between the person's accounts:
 * neutral outflow and inflow of the same value, in connected accounts, up to three days apart.
 */
export function pairConnectedTransfers(
  state: LedgerState,
  context: Pick<CommandContext, "now">,
) {
  const open = state.entries.filter(
    (e) =>
      e.kind === "adjustment" &&
      e.origin.type === "import" &&
      !!e.origin.connectionId &&
      e.status === "posted" &&
      !e.reconciliationId,
  );
  const used = new Set<string>();
  for (const out of open.filter((e) => e.direction === "out")) {
    const [inn] = open
      .filter(
        (e) =>
          e.direction === "in" &&
          !used.has(e.id) &&
          e.accountId !== out.accountId &&
          e.currency === out.currency &&
          new Money(e.amount).eq(out.amount) &&
          daysApart(e.date, out.date) <= 3,
      )
      .sort(
        (a, b) =>
          daysApart(a.date, out.date) - daysApart(b.date, out.date) ||
          a.id.localeCompare(b.id),
      );
    if (!inn) continue;
    used.add(inn.id);
    linkTransfer(
      state,
      {
        outflowId: out.id,
        inflowId: inn.id,
        outflowVersion: out.version,
        inflowVersion: inn.version,
      },
      context,
    );
  }
}

/**
 * Finds, among the account outflows, the ones that paid a card according to its statement, and marks
 * them as invoice payments: cash, never consumption twice. Answers which statement payments an entry
 * now represents. A plain outflow counts only when it is the single one of that value on that day.
 */
export function settleConnectedPayments(
  state: LedgerState,
  input: {
    cardId: string;
    payments: readonly {
      externalId: string;
      date: string;
      amount: string;
      cycle: string;
    }[];
  },
  context: Pick<CommandContext, "now">,
): string[] {
  const { cardId, payments } = input;
  const used = new Set<string>();
  const settled: string[] = [];
  for (const payment of payments) {
    const near = state.entries
      .filter(
        (e) =>
          e.kind === "expense" &&
          e.status === "posted" &&
          !used.has(e.id) &&
          new Money(e.amount).eq(payment.amount) &&
          daysApart(e.date, payment.date) <= 3,
      )
      .sort(
        (a, b) =>
          daysApart(a.date, payment.date) - daysApart(b.date, payment.date),
      );
    const known = near.find((e) => e.cardPayment?.cardId === cardId);
    const free = near.filter(
      (e) =>
        !e.cardPayment &&
        !e.reconciliationId &&
        !e.ruleExempt &&
        !e.splits?.length,
    );
    const sameDay = free.filter((e) => e.date === payment.date);
    const entry =
      known ??
      free.find((e) => /\bfatura\b/iu.test(e.description)) ??
      (sameDay.length === 1 ? sameDay[0] : undefined);
    if (!entry) continue;
    used.add(entry.id);
    settled.push(payment.externalId);
    if (known) continue;
    Object.assign(entry, {
      categoryId: null,
      cardPayment: { cardId, cycle: payment.cycle },
    });
    revise(entry, context.now);
  }
  return settled;
}

/**
 * Records a manual movement, or a card payment that never exceeds what the invoice owes. A
 * repeated `requestId` answers the first entry; a different request under it is a conflict.
 */
export function insertEntry(
  state: LedgerState,
  input: {
    tenantId: string;
    requestId: string;
    details: EntryDetails;
    payment: CardPayment | null;
  },
  context: Context,
) {
  const { requestId, payment, details: provided } = input;
  const fingerprint = JSON.stringify(provided);
  const previous = state.requests[requestId];
  if (previous) {
    const existing = state.entries.find((item) => item.id === previous.entryId);
    // A retried request after the entry was removed must not bring it back.
    if (previous.fingerprint !== fingerprint || !existing)
      throw new ApplicationFailure("conflict");
    return presentEntry(existing);
  }
  const { details, ruleId } = applyRules(
    state,
    withSplitIds(provided, context.newId),
  );
  checkReferences(state, details);
  if (payment) {
    // Atomic under the tenant lock: payments never exceed what the invoice owes.
    const paid = state.entries
      .filter(
        (item) =>
          item.cardPayment?.cardId === payment.cardId &&
          item.cardPayment.cycle === payment.cycle &&
          item.status === "posted",
      )
      .reduce((sum, item) => sum.plus(item.amount), new Money(0));
    if (paid.plus(details.amount).gt(payment.invoiceTotal))
      throw new ApplicationFailure("invalid");
  }
  checkEntryRoom(state);
  const recordedAt = context.now;
  const entry: Entry = {
    ...details,
    id: context.newId(),
    tenantId: input.tenantId,
    version: 1,
    ruleId,
    origin: {
      type: "manual" as const,
      recordedAt,
      // What the user or source gave, before any rule: the original stays traceable (RF-02).
      original: structuredClone(provided),
    },
    history: [{ version: 1, recordedAt, details: structuredClone(details) }],
  };
  state.entries.push(entry);
  state.requests[requestId] = { fingerprint, entryId: entry.id };
  return presentEntry(entry);
}

/** A manual edit wins over rules, and a reviewed record leaves its conciliation. */
export function updateEntry(
  state: LedgerState,
  input: {
    id: string;
    version: number;
    details: EntryDetails;
    confirmReconciled?: boolean;
  },
  context: Context,
) {
  const { id, version, details: provided, confirmReconciled } = input;
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) throw new ApplicationFailure("notFound");
  if (entry.version !== version)
    throw new ApplicationFailure("conflict", entrySubject(id));
  // Nature is immutable: transfers are edited as one linked operation.
  if (entry.kind !== provided.kind) throw new ApplicationFailure("invalid");
  if (entry.reconciliationId && !confirmReconciled)
    throw new ApplicationFailure("conflict");
  const details = withSplitIds(provided, context.newId);
  checkReferences(state, details);
  // Cleared optional fields must not survive from the previous revision.
  Object.assign(
    entry,
    {
      splits: null,
      direction: null,
      destinationAmount: null,
      destinationCurrency: null,
    },
    details,
    { version: version + 1 },
  );
  entry.ruleExempt = true;
  if (entry.reconciliationId) entry.reconciliationId = null;
  entry.history.push({
    version: entry.version,
    recordedAt: context.now,
    details: structuredClone(details),
  });
  return presentEntry(entry);
}

/**
 * Removes a typing mistake. The row stays as a tombstone, so balances, invoices and analyses stop
 * counting it at once. Conciliated records ask confirmation.
 */
export function removeEntry(
  state: LedgerState,
  input: { id: string; version: number; confirmReconciled?: boolean },
) {
  const { id } = input;
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) throw new ApplicationFailure("notFound");
  if (entry.version !== input.version)
    throw new ApplicationFailure("conflict", entrySubject(id));
  if (entry.reconciliationId && !input.confirmReconciled)
    throw new ApplicationFailure("conflict");
  state.entries = state.entries.filter((item) => item.id !== id);
  state.attachments = state.attachments.filter((item) => item.entryId !== id);
  return { id };
}

/**
 * Undoes `removeEntry`: the same record comes back with its parts, tags, transfer ends, origin and
 * the attachments that left with it. What other modules point at by id (occurrence, split, income)
 * was never erased, so it answers again. `version` is the one that was removed; the removal took the
 * next, so the entry returns two ahead. A repeated request answers the entry already restored.
 * Nothing comes back by halves: whatever took its place meanwhile makes it a conflict.
 */
export function restoreEntry(
  state: LedgerState,
  input: { id: string; version: number },
  removed: RemovedEntry | null,
) {
  const { id, version } = input;
  const conflict = () => new ApplicationFailure("conflict", entrySubject(id));
  const live = state.entries.find((item) => item.id === id);
  if (live) {
    if (live.version !== version + 2) throw conflict();
    return presentEntry(live);
  }
  if (!removed) throw new ApplicationFailure("notFound");
  const entry = structuredClone(removed.entry);
  if (entry.version !== version) throw conflict();
  checkEntryRoom(state);
  try {
    checkReferences(state, entry);
  } catch {
    throw conflict();
  }
  const sources = (item: Entry) =>
    [item.origin.externalId, item.mergedEnd?.origin.externalId].filter(
      (source) => !!source,
    );
  const own = new Set(sources(entry));
  if (state.entries.some((item) => sources(item).some((s) => own.has(s))))
    throw conflict();
  const removedAt = Date.parse(removed.removedAt);
  const payment = entry.cardPayment;
  if (
    payment &&
    state.entries.some(
      (item) =>
        item.cardPayment?.cardId === payment.cardId &&
        item.cardPayment.cycle === payment.cycle &&
        Date.parse(item.origin.recordedAt) >= removedAt,
    )
  )
    throw conflict();
  // Another adjustment already covers the difference this one recorded.
  const adjusted =
    entry.origin.type === "reconciliation" &&
    state.reconciliations.find((item) => item.id === entry.origin.batchId);
  if (adjusted && adjusted.adjustmentEntryId !== id) throw conflict();
  const conferred = state.reconciliations.some(
    (item) =>
      item.id === entry.reconciliationId &&
      item.status === "closed" &&
      item.entryIds.includes(id),
  );
  if (entry.reconciliationId && !conferred) entry.reconciliationId = null;
  entry.version = version + 2;
  // The batch change that touched it last can still be undone.
  for (const batch of state.batches)
    for (const item of batch.items)
      if (item.entryId === id && item.versionAfter === version)
        item.versionAfter = entry.version;
  state.entries.push(entry);
  state.attachments.push(...structuredClone(removed.attachments));
  return presentEntry(entry);
}

// ---- batch editing ----

/** What a batch change does to one entry; categories never touch transfers, splits or payments. */
export function batchEffect(
  entry: Entry,
  change: z.infer<typeof batchPreviewSchema>["change"],
) {
  const categorizable =
    (entry.kind === "income" || entry.kind === "expense") &&
    !entry.cardPayment &&
    !entry.splits?.length;
  const categoryId =
    change.categoryId !== undefined && categorizable
      ? change.categoryId
      : entry.categoryId;
  const tagIds = [
    ...new Set([
      ...entry.tagIds.filter((id) => !change.removeTagIds?.includes(id)),
      ...(change.addTagIds ?? []),
    ]),
  ].slice(0, 20);
  return {
    categoryId,
    tagIds,
    payee: change.payee ?? entry.payee,
    status: change.status ?? entry.status,
  };
}

/** All or nothing: one stale version or foreign id rejects the whole selection. */
export function applyBatch(
  state: LedgerState,
  input: z.infer<typeof batchApplySchema>,
  context: Pick<CommandContext, "now">,
) {
  const { items, change, requestId } = input;
  const done = state.batches.find((item) => item.id === requestId);
  if (done) return { batchId: done.id, affected: done.items.length };
  for (const id of [
    ...(change.categoryId ? [change.categoryId] : []),
    ...(change.addTagIds ?? []),
  ])
    if (!state.labels.some((label) => label.id === id))
      throw new ApplicationFailure("notFound");
  const now = context.now;
  const batchItems = [];
  for (const { id, version } of items) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) throw new ApplicationFailure("notFound");
    if (entry.version !== version)
      throw new ApplicationFailure("conflict", entrySubject(id));
    if (entry.reconciliationId) continue;
    const next = batchEffect(entry, change);
    const before = {
      categoryId: entry.categoryId,
      tagIds: [...entry.tagIds],
      payee: entry.payee,
      status: entry.status,
    };
    if (
      next.categoryId === before.categoryId &&
      next.payee === before.payee &&
      next.status === before.status &&
      next.tagIds.join() === before.tagIds.join()
    )
      continue;
    Object.assign(entry, next);
    entry.ruleExempt = true;
    revise(entry, now);
    batchItems.push({ entryId: id, before, versionAfter: entry.version });
  }
  state.batches.push({
    id: requestId,
    version: 0,
    recordedAt: now,
    items: batchItems,
    undoneAt: null,
  });
  return { batchId: requestId, affected: batchItems.length };
}

/** Undo refuses to run over later edits: it never overwrites a newer correction. */
export function undoBatch(
  state: LedgerState,
  input: { batchId: string },
  context: Pick<CommandContext, "now">,
) {
  const { batchId } = input;
  const batch = state.batches.find((item) => item.id === batchId);
  if (!batch) throw new ApplicationFailure("notFound");
  if (batch.undoneAt) throw new ApplicationFailure("conflict");
  for (const item of batch.items) {
    const entry = state.entries.find((e) => e.id === item.entryId);
    if (!entry || entry.version !== item.versionAfter)
      throw new ApplicationFailure("conflict");
    Object.assign(entry, item.before);
    revise(entry, context.now);
  }
  batch.undoneAt = context.now;
  return { batchId, restored: batch.items.length };
}

// ---- rules ----

export function saveRule(
  state: LedgerState,
  input: { id?: string; version?: number; data: z.infer<typeof ruleSchema> },
  context: Pick<CommandContext, "newId">,
) {
  const { id, version, data } = input;
  for (const labelId of [
    ...(data.setCategoryId ? [data.setCategoryId] : []),
    ...data.addTagIds,
  ])
    if (!state.labels.some((label) => label.id === labelId))
      throw new ApplicationFailure("notFound");
  if (id) {
    const rule = state.rules.find((item) => item.id === id);
    if (!rule) throw new ApplicationFailure("notFound");
    if (rule.version !== version)
      throw new ApplicationFailure("conflict", {
        collection: "ledger.rules",
        id,
      });
    Object.assign(rule, data);
    return rule;
  }
  if (state.rules.length >= 200) throw new ApplicationFailure("capacity");
  const rule: Rule = { ...data, id: context.newId(), version: 0 };
  state.rules.push(rule);
  return rule;
}

export function removeRule(state: LedgerState, input: { id: string }) {
  if (!state.rules.some((item) => item.id === input.id))
    throw new ApplicationFailure("notFound");
  state.rules = state.rules.filter((item) => item.id !== input.id);
  return { id: input.id };
}

/** Only this rule decides here; records the user corrected by hand stay out. */
export function ruleTargets(state: LedgerState, ruleId: string) {
  const rule = state.rules.find((item) => item.id === ruleId);
  if (!rule) throw new ApplicationFailure("notFound");
  return {
    rule,
    targets: state.entries.filter(
      (entry) =>
        !entry.ruleExempt &&
        !entry.reconciliationId &&
        matchingRule([{ ...rule, active: true }], entry),
    ),
  };
}

export function applyRuleToHistory(
  state: LedgerState,
  input: { ruleId: string },
  context: Pick<CommandContext, "now">,
) {
  const { rule, targets } = ruleTargets(state, input.ruleId);
  let affected = 0;
  for (const entry of targets) {
    const next = applyRule(rule, entry);
    if (
      next.categoryId === entry.categoryId &&
      next.payee === entry.payee &&
      next.tagIds.join() === entry.tagIds.join()
    )
      continue;
    entry.categoryId = next.categoryId;
    entry.payee = next.payee;
    entry.tagIds = next.tagIds;
    entry.ruleId = rule.id;
    revise(entry, context.now);
    affected += 1;
  }
  return { affected };
}

// ---- saved views ----

export function saveView(
  state: LedgerState,
  input: z.infer<typeof viewSchema>,
  context: Pick<CommandContext, "newId">,
) {
  const { min = null, max = null, ...filters } = input.filters;
  if (state.views.length >= 50) throw new ApplicationFailure("capacity");
  if (
    state.views.some(
      (view) => view.name.toLowerCase() === input.name.toLowerCase(),
    )
  )
    throw new ApplicationFailure("conflict");
  const view: SavedView = {
    id: context.newId(),
    version: 0,
    name: input.name,
    filters: filters as SavedView["filters"],
    min,
    max,
  };
  state.views.push(view);
  return view;
}

export function removeView(state: LedgerState, input: { id: string }) {
  if (!state.views.some((item) => item.id === input.id))
    throw new ApplicationFailure("notFound");
  state.views = state.views.filter((item) => item.id !== input.id);
  return { id: input.id };
}

// ---- own transfers ----

/**
 * Associates an outflow and an inflow as one transfer. The inflow leaves the active list but is
 * kept inside the operation, so the association can be undone with every field intact.
 */
export function linkTransfer(
  state: LedgerState,
  input: {
    outflowId: string;
    inflowId: string;
    outflowVersion: number;
    inflowVersion: number;
  },
  context: Pick<CommandContext, "now">,
) {
  const { outflowId, inflowId, outflowVersion, inflowVersion } = input;
  const out = state.entries.find((item) => item.id === outflowId);
  const inn = state.entries.find((item) => item.id === inflowId);
  if (!out || !inn) throw new ApplicationFailure("notFound");
  if (out.version !== outflowVersion)
    throw new ApplicationFailure("conflict", entrySubject(outflowId));
  if (inn.version !== inflowVersion)
    throw new ApplicationFailure("conflict", entrySubject(inflowId));
  if (
    !(
      out.kind === "expense" ||
      (out.kind === "adjustment" && out.direction === "out")
    ) ||
    !(
      inn.kind === "income" ||
      (inn.kind === "adjustment" && inn.direction === "in")
    ) ||
    out.accountId === inn.accountId ||
    out.cardPayment ||
    out.reconciliationId ||
    inn.reconciliationId
  )
    throw new ApplicationFailure("invalid");
  const sameCurrency = out.currency === inn.currency;
  if (sameCurrency && !new Money(out.amount).eq(inn.amount))
    throw new ApplicationFailure("invalid");
  const previous = structuredClone(detailsOf(out));
  const { tenantId, ...end } = inn;
  void tenantId;
  Object.assign(out, {
    kind: "transfer",
    direction: null,
    destinationAccountId: inn.accountId,
    destinationDate: inn.date,
    destinationAmount: sameCurrency ? null : inn.amount,
    destinationCurrency: sameCurrency ? null : inn.currency,
    categoryId: null,
    splits: null,
    status: "posted",
    mergedFrom: previous,
    mergedEnd: structuredClone(end),
  });
  revise(out, context.now);
  state.entries = state.entries.filter((item) => item.id !== inflowId);
  return presentEntry(out);
}

export function unlinkTransfer(
  state: LedgerState,
  input: { id: string; tenantId: string },
  context: Context,
) {
  const entry = state.entries.find((item) => item.id === input.id);
  if (!entry) throw new ApplicationFailure("notFound");
  if (!entry.mergedFrom || !entry.mergedEnd)
    throw new ApplicationFailure("invalid");
  const { mergedFrom, mergedEnd } = entry;
  Object.assign(entry, mergedFrom, {
    destinationAmount: null,
    destinationCurrency: null,
    mergedFrom: null,
    mergedEnd: null,
  });
  revise(entry, context.now);
  // The second end returns under a new id: its previous row remains a tombstone.
  const restored: Entry = {
    ...structuredClone(mergedEnd),
    id: context.newId(),
    tenantId: input.tenantId,
    version: 1,
  };
  state.entries.push(restored);
  return { outflow: presentEntry(entry), inflow: presentEntry(restored) };
}

// ---- exchange rates ----

/** One rate per currency and day: saving the same day replaces it. */
export function saveRate(
  state: LedgerState,
  input: z.infer<typeof rateSchema>,
  context: Pick<CommandContext, "newId">,
) {
  if (!new Money(input.rate).gt(0)) throw new ApplicationFailure("invalid");
  const previous = state.rates.find(
    (item) => item.currency === input.currency && item.date === input.date,
  );
  if (previous) return Object.assign(previous, input);
  if (state.rates.length >= 5000) throw new ApplicationFailure("capacity");
  const rate: FxRate = { ...input, id: context.newId(), version: 0 };
  state.rates.push(rate);
  return rate;
}

export function removeRate(state: LedgerState, input: { id: string }) {
  if (!state.rates.some((item) => item.id === input.id))
    throw new ApplicationFailure("notFound");
  state.rates = state.rates.filter((item) => item.id !== input.id);
  return { id: input.id };
}
