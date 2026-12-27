import { z } from "zod";
import {
  ApplicationFailure,
  isApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { Accounts } from "@/modules/accounts/application/accounts";
import type { Ledger } from "@/modules/transactions/application/ledger";
import type { Cards } from "@/modules/cards/application/cards";
import type { Investments } from "@/modules/investments/application/investments";
import type { Balances } from "@/modules/balances/application/balances";
import {
  cycleDueIn,
  settledCycles,
  suggestCycle,
  type Card,
} from "@/modules/cards/domain/card";
import { findInstitution } from "@/modules/institutions/catalog";
import { institutionNamed } from "@/modules/institutions/suggestions";
import { todayInBrazil } from "@/lib/brazil-date";
import { day } from "@/modules/transactions/contracts/validation";
import {
  matchingRule,
  Money,
  type EntryDetails,
} from "@/modules/transactions/domain/ledger";
import {
  financeProducts,
  FinanceFailure,
  type FinanceConnection,
  type FinanceKeys,
  type FinanceKeyStore,
  type FinanceRepository,
  type FinanceResource,
  type FinanceResult,
  type FinanceState,
  type FinanceTransaction,
  type OpenFinanceConnector,
} from "./ports";
import {
  bankOf,
  connectionView,
  firstDay,
  type ConnectionsView,
} from "./read-models/connections";
import {
  itemIdPattern,
  type KeysOutcome,
  type LinkOutcome,
} from "./read-models/connect-flow";

const keysSchema = z
  .object({
    clientId: z.string().trim().min(1).max(200),
    clientSecret: z.string().trim().min(1).max(500),
  })
  .strict();
const itemSchema = z.string().trim().toLowerCase().regex(itemIdPattern);
const bankSchema = z.union([
  z
    .object({ institutionId: z.string().refine((id) => !!findInstitution(id)) })
    .strict(),
  z.object({ name: z.string().trim().min(1).max(60) }).strict(),
]);
const linkSchema = z.object({ bank: bankSchema, itemId: itemSchema }).strict();
const relinkSchema = z.object({ itemId: itemSchema }).strict();
const selectionSchema = z
  .object({
    externalId: z.string().min(1).max(500),
    localId: z.string().uuid().nullable(),
    create: z.boolean(),
    closingDay: z.number().int().min(1).max(31).optional(),
    dueDay: z.number().int().min(1).max(31).optional(),
  })
  .strict()
  .refine((v) => (v.create ? v.localId === null : v.localId !== null));
const confirmSchema = z
  .object({
    revision: z.string().uuid(),
    selections: z
      .array(selectionSchema)
      .min(1)
      .max(200)
      .refine((v) => new Set(v.map((s) => s.externalId)).size === v.length),
  })
  .strict();
const emptyResult = (): FinanceResult => ({
  created: 0,
  associated: 0,
  updated: 0,
  duplicates: 0,
  review: 0,
  failed: 0,
  partial: false,
});
/** Every position of an institution is chosen together and lives in one investment account. */
const investmentsGroup = "investments";
const order = { account: 0, card: 1, investment: 2 } as const;
type NamedResource = Pick<FinanceResource, "kind" | "name">;
type NamedBank = Pick<FinanceConnection, "institutionId" | "institutionName">;
const sameBank = (one: NamedBank, other: NamedBank) =>
  (bankOf(one)?.id ?? one.institutionName) ===
  (bankOf(other)?.id ?? other.institutionName);
/** What a record created for a resource is called. */
const recordName = (
  { institutionName }: Pick<FinanceConnection, "institutionName">,
  { kind, name }: NamedResource,
) =>
  `${institutionName} · ${kind === "investment" ? "Investimentos" : name}`.slice(
    0,
    80,
  );
/**
 * The bank of the catalog behind a resource. A position names what was bought, which may be from
 * another bank, so only the institution itself says where it is held.
 */
const catalogInstitution = (
  connection: NamedBank,
  { kind, name }: NamedResource,
) =>
  (
    bankOf(connection) ??
    (kind === "investment" ? null : institutionNamed(name))
  )?.id ?? null;
/** The day a position is true: its own, or else the day the provider last updated or read it. */
function positionDay(
  { balanceAt, providerUpdatedAt }: FinanceResource,
  queriedAt: string,
) {
  const own = balanceAt?.slice(0, 10);
  if (day.safeParse(own).success) return own!;
  const updated = Date.parse(providerUpdatedAt ?? "");
  return todayInBrazil(new Date(Number.isNaN(updated) ? queriedAt : updated));
}
/** The invoice of a charge: the bank's own, or the one its date falls in. */
const cycleOf = (
  card: Pick<Card, "closingDay" | "dueDay" | "termsHistory">,
  transaction: FinanceTransaction,
) =>
  transaction.cycle ??
  (transaction.dueMonth
    ? cycleDueIn(card, transaction.dueMonth)
    : transaction.cycleFromDate
      ? suggestCycle(card, transaction.date)
      : null);
const usable = (
  transaction: FinanceTransaction,
): transaction is FinanceTransaction & { amount: string } =>
  !transaction.review &&
  transaction.amount !== null &&
  day.safeParse(transaction.date).success &&
  transaction.currency === "BRL" &&
  new Money(transaction.amount).gt(0);
/** An open card charge is only known to belong to an invoice when the bank says which one. */
const unplaced = (kind: FinanceResource["kind"], t: FinanceTransaction) =>
  kind === "card" && t.status === "pending" && !t.dueMonth;
/**
 * How a bank movement is recorded. Money going to or from the investments held here is a transfer;
 * between the person's own banks it is neutral until both ends are known, then they are joined.
 */
function movementOf(
  { role, credit, date }: FinanceTransaction,
  accountId: string,
  investmentAccountId: string | null,
): Pick<
  EntryDetails,
  | "kind"
  | "accountId"
  | "destinationAccountId"
  | "destinationDate"
  | "direction"
> {
  const plain = {
    accountId,
    destinationAccountId: null,
    destinationDate: null,
  };
  if (role === "own-transfer" || role === "investment")
    return role === "investment" && investmentAccountId
      ? {
          kind: "transfer",
          accountId: credit ? investmentAccountId : accountId,
          destinationAccountId: credit ? accountId : investmentAccountId,
          destinationDate: date,
        }
      : { ...plain, kind: "adjustment", direction: credit ? "in" : "out" };
  return { ...plain, kind: credit ? "income" : "expense" };
}
const isRefusal = (error: unknown) =>
  error instanceof FinanceFailure && error.code === "authentication";
interface Work {
  read: () => Promise<FinanceState>;
  save: (state: FinanceState) => Promise<void>;
  /** Opens the keys of this space, only for the operations that ask the bank. */
  provider: () => Promise<OpenFinanceConnector>;
  /** Records that Pluggy stopped accepting the keys that `provider` opened. */
  refused: () => Promise<void>;
  write: AccessContext;
}
/** Owns the keys, connection membership, preview approval and replay; no provider DTO reaches the ledger. */
export class OpenFinance {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: FinanceRepository,
    private readonly keys: FinanceKeyStore,
    /** One reader per operation: neither the keys nor what they open outlive it. */
    private readonly connect: (keys: FinanceKeys) => OpenFinanceConnector,
    private readonly services: {
      accounts: Accounts;
      ledger: Ledger;
      cards: Cards;
      investments: Investments;
      balances: Balances;
    },
    private readonly runtime: {
      id(): string;
      now(): string;
      referenceId(value: string): string;
      /** Only Pluggy's test banks are read here (D-50). */
      testOnly: boolean;
    },
  ) {}
  private async lock<T>(
    session: string | undefined,
    action: (work: Work) => Promise<T>,
  ): Promise<T> {
    const write = await this.access.authorize(session, "accounts:write");
    const read = await this.access.authorize(session, "accounts:read");
    try {
      return await this.repository.exclusive(write, read, async (get, save) => {
        let used: string | null = null;
        const provider = async () => {
          const stored = await this.keys.read(read);
          if (!stored || stored.refusedAt)
            throw new ApplicationFailure("conflict");
          used = stored.savedAt;
          const { clientId, clientSecret } = stored;
          return this.connect({ clientId, clientSecret });
        };
        // Still under the lock: a pair saved meanwhile is never the one marked.
        const refused = async () => {
          if (used) await this.keys.refuse(write, used, this.runtime.now());
        };
        try {
          return await action({ read: get, save, provider, refused, write });
        } catch (error) {
          if (isRefusal(error)) await refused();
          throw error;
        }
      });
    } catch (error) {
      if (error instanceof FinanceFailure)
        throw new ApplicationFailure("serviceUnavailable");
      throw error;
    }
  }
  private find(state: FinanceState, id: string) {
    const connection = state.connections.find((c) => c.id === id);
    if (!connection) throw new ApplicationFailure("notFound");
    return connection;
  }
  async overview(session: string | undefined): Promise<ConnectionsView> {
    const context = await this.access.authorize(session, "accounts:read");
    const [state, keys] = await Promise.all([
      this.repository.read(context),
      this.keys.status(context),
    ]);
    return {
      keys: keys && { hint: keys.hint, refusedAt: keys.refusedAt },
      testOnly: this.runtime.testOnly,
      connections: state.connections.map(connectionView),
    };
  }
  /** Checks the pair with the provider first: one it does not accept never replaces what is saved. */
  async saveKeys(
    session: string | undefined,
    input: unknown,
  ): Promise<{ outcome: KeysOutcome }> {
    const parsed = keysSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const keys = parsed.data;
    return this.lock(session, async ({ read, save, write }) => {
      try {
        await this.connect(keys).verify();
      } catch (error) {
        if (isRefusal(error)) return { outcome: "refused" };
        throw error;
      }
      await this.keys.save(write, {
        ...keys,
        hint: keys.clientId.slice(-4),
        savedAt: this.runtime.now(),
        refusedAt: null,
      });
      const state = await read();
      // What stopped with the old pair is read again on the next round of the worker.
      for (const connection of state.connections) connection.nextSyncAt = null;
      await save(state);
      return { outcome: "saved" };
    });
  }
  /** The banks and all they brought stay; they are just not read any more. */
  async removeKeys(session: string | undefined) {
    return this.lock(session, async ({ write }) => {
      await this.keys.remove(write);
      return { removed: true };
    });
  }
  /** Brings a bank in by the identifier Pluggy gives it. Nothing is stored before Pluggy knows it. */
  async link(
    session: string | undefined,
    input: unknown,
  ): Promise<LinkOutcome> {
    const parsed = linkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { bank, itemId } = parsed.data;
    const institutionId =
      "institutionId" in bank ? bank.institutionId : bank.name;
    const institutionName =
      "institutionId" in bank
        ? findInstitution(bank.institutionId)!.name
        : bank.name;
    return this.attach(session, itemId, ({ connections }) => {
      const wanted = { institutionId, institutionName };
      const over = connections.filter(({ status }) => status === "revoked");
      return {
        ...wanted,
        // The same bank again keeps its record, and with it the identity of what it brought.
        previous:
          over.find(({ externalId }) => externalId === itemId) ??
          over.find((connection) => sameBank(connection, wanted)),
      };
    });
  }
  /** Another identifier for a bank that is already here: what comes is looked at again. */
  async relink(
    session: string | undefined,
    id: string,
    input: unknown,
  ): Promise<LinkOutcome> {
    const parsed = relinkSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.attach(session, parsed.data.itemId, (state) => {
      const previous = this.find(state, id);
      const { institutionId, institutionName } = previous;
      return { institutionId, institutionName, previous };
    });
  }
  private async attach(
    session: string | undefined,
    itemId: string,
    target: (
      state: FinanceState,
    ) => NamedBank & { previous?: FinanceConnection },
  ): Promise<LinkOutcome> {
    return this.lock(session, async ({ read, save, provider, refused }) => {
      const state = await read();
      const { previous, ...bank } = target(state);
      const holder = state.connections.find(
        ({ externalId }) => externalId === itemId,
      );
      if (holder && (holder !== previous || holder.status !== "revoked")) {
        // The person left before the data came: the same bank goes on from there.
        const unfinished =
          !holder.confirmedAt &&
          holder.status !== "revoked" &&
          (holder === previous || sameBank(holder, bank));
        return unfinished
          ? { outcome: "linked", id: holder.id }
          : { outcome: "taken", bank: holder.institutionName };
      }
      if (!previous && state.connections.length >= 30)
        throw new ApplicationFailure("capacity");
      const connector = await provider();
      let consent;
      try {
        consent = await connector.consent(itemId);
      } catch (error) {
        if (!(error instanceof FinanceFailure)) throw error;
        if (error.code === "not-found") return { outcome: "not-found" };
        if (error.code === "test-only") return { outcome: "test-only" };
        if (!isRefusal(error)) throw error;
        await refused();
        return { outcome: "refused" };
      }
      if (consent.externalId !== itemId)
        throw new FinanceFailure("invalid-response");
      const connection: FinanceConnection = {
        ...bank,
        ...consent,
        id: previous?.id ?? this.runtime.id(),
        version: previous?.version ?? 0,
        acceptedAt: this.runtime.now(),
        // It is previewed again; what was imported keeps its identity by this ID.
        confirmedAt: null,
        lastConsultedAt: previous?.lastConsultedAt ?? null,
        lastResult: null,
        nextSyncAt: null,
        selections: [],
        earlier: previous?.selections.length
          ? previous.selections
          : previous?.earlier,
        preview: null,
        collection: null,
        since: previous && firstDay(previous),
        runs: previous?.runs ?? [],
      };
      if (previous)
        state.connections[state.connections.indexOf(previous)] = connection;
      else state.connections.push(connection);
      await save(state);
      return { outcome: "linked", id: connection.id };
    });
  }
  private async collect(
    connector: OpenFinanceConnector,
    connection: FinanceConnection,
    checkpoint: () => Promise<void>,
  ) {
    const consent = await connector.consent(connection.externalId);
    if (consent.externalId !== connection.externalId)
      throw new FinanceFailure("invalid-response");
    Object.assign(connection, consent);
    await checkpoint();
    if (connection.status !== "authorised")
      throw new ApplicationFailure("conflict");
    const resources: FinanceResource[] = [];
    const warnings = new Set<string>(["history-window"]);
    if (consent.partial) warnings.add("partial");
    if (consent.awaitingResources) warnings.add("awaiting-resources");
    const work = (connection.collection ??= {
      queriedAt: this.runtime.now(),
      productIndex: 0,
      resourceCursor: null,
      resources: [],
      transactionIndex: 0,
      transactionCursor: null,
      seen: [],
    });
    const advance = (key: string, cursor: string | null) => {
      if (cursor && work.seen.includes(`${key}:${cursor}`))
        throw new FinanceFailure("invalid-response");
      if (cursor) work.seen.push(`${key}:${cursor}`);
      if (work.seen.length > 1000 || work.resources.length > 200)
        throw new FinanceFailure("invalid-response");
    };
    while (work.productIndex < financeProducts.length) {
      const product = financeProducts[work.productIndex]!;
      const page = await connector.resources(
        connection.externalId,
        product,
        work.resourceCursor,
      );
      // What was already sold or redeemed is followed only by whoever was tracking it.
      work.resources.push(
        ...page.data.filter(
          (r) =>
            !r.closed ||
            connection.selections.some((s) => s.externalId === r.externalId),
        ),
      );
      advance(`resources:${product}`, page.nextCursor);
      work.resourceCursor = page.nextCursor;
      if (!page.nextCursor) work.productIndex += 1;
      await checkpoint();
    }
    while (work.transactionIndex < work.resources.length) {
      const resource = work.resources[work.transactionIndex]!;
      const page = await connector.transactions(
        resource,
        work.transactionCursor,
      );
      const known = new Set(resource.transactions.map((t) => t.externalId));
      resource.transactions.push(
        ...page.data.filter((t) => !known.has(t.externalId)),
      );
      if (resource.transactions.length > 20000)
        throw new FinanceFailure("invalid-response");
      advance(`transactions:${resource.externalId}`, page.nextCursor);
      work.transactionCursor = page.nextCursor;
      if (!page.nextCursor) work.transactionIndex += 1;
      await checkpoint();
    }
    for (const resource of work.resources) {
      if (
        resource.partial ||
        resource.transactions.some(
          (t) => !t.amount || !day.safeParse(t.date).success,
        )
      )
        warnings.add("missing-fields");
      if (
        resource.kind === "investment" &&
        resource.transactions.some((t) => t.review)
      )
        warnings.add("investment-movements-review");
      if (resource.kind === "card" && !resource.terms)
        warnings.add("card-terms-required");
      resources.push(resource);
    }
    if (new Set(resources.map((r) => r.externalId)).size !== resources.length)
      throw new FinanceFailure("invalid-response");
    connection.lastConsultedAt = this.runtime.now();
    // Read before the snapshot is replaced: a shorter answer does not take days away.
    connection.since = firstDay(connection, resources);
    connection.preview = {
      revision: this.runtime.id(),
      queriedAt: work.queriedAt,
      resources,
      warnings: [...warnings],
    };
    connection.collection = null;
  }
  async preview(session: string | undefined, id: string) {
    return this.lock(session, async ({ read, save, provider }) => {
      const state = await read(),
        connection = this.find(state, id);
      if (connection.status === "revoked")
        throw new ApplicationFailure("conflict");
      await this.collect(await provider(), connection, () => save(state));
      await save(state);
      const preview = connection.preview!;
      const candidates = preview.resources.flatMap((resource) =>
        resource.transactions.map((t) => ({
          ...t,
          externalId: `${connection.id}:${resource.externalId}:${t.externalId}`,
        })),
      );
      const cash = await this.services.ledger.inspectConnected(
        session,
        candidates,
      );
      const charges = await this.services.cards.inspectConnected(
        session,
        candidates,
      );
      const issues: {
        resourceId: string;
        externalId: string;
        date: string;
        description: string;
        reason:
          | "missing-fields"
          | "possible-duplicate"
          | "manual-conflict"
          | "unsupported-movement";
      }[] = [];
      const linked = new Set(
        state.connections
          .filter((c) => c.status !== "revoked")
          .flatMap((c) => c.selections.map((s) => s.localId)),
      );
      const accounts = (await this.services.accounts.list(session)).filter(
        (a) => !a.archived && a.currency === "BRL",
      );
      const cards = (await this.services.cards.list(session)).filter(
        (c) => !c.archived && c.currency === "BRL",
      );
      /** Where the resource goes when that is known, or the records only the person can tell apart. */
      const placeOf = ({ kind, externalId }: FinanceResource) => {
        const local =
          kind === "card"
            ? cards
            : accounts.filter(
                (a) => (a.type === "investment") === (kind === "investment"),
              );
        const earlier = connection.earlier?.find(
          (s) => s.externalId === externalId,
        )?.localId;
        const localId = local.find((item) => item.id === earlier)?.id ?? null;
        return {
          localId,
          candidates: localId
            ? []
            : local
                .filter((item) => !linked.has(item.id))
                .map(({ id, nickname }) => ({ id, nickname })),
        };
      };
      const resources = preview.resources.map((resource) => {
        const dates = resource.transactions
          .map((t) => t.date)
          .filter((d) => day.safeParse(d).success)
          .sort();
        const estimated = { create: 0, update: 0, duplicates: 0, review: 0 };
        if (
          !connection.selections.some(
            (s) => s.externalId === resource.externalId,
          )
        )
          estimated.create += 1;
        for (const transaction of resource.transactions) {
          const externalId = `${connection.id}:${resource.externalId}:${transaction.externalId}`;
          const inspected =
            resource.kind === "account"
              ? cash[externalId]
              : resource.kind === "card"
                ? charges[externalId]
                : "create";
          const action = inspected === "manual-conflict" ? "review" : inspected;
          const missing =
            !transaction.amount ||
            !day.safeParse(transaction.date).success ||
            transaction.currency !== "BRL";
          const unsupported =
            transaction.review || unplaced(resource.kind, transaction);
          if (missing || unsupported || action === "review") {
            estimated.review += 1;
            if (issues.length < 100)
              issues.push({
                resourceId: resource.externalId,
                externalId: transaction.externalId,
                date: transaction.date,
                description: transaction.description,
                reason: missing
                  ? "missing-fields"
                  : unsupported
                    ? "unsupported-movement"
                    : inspected === "manual-conflict"
                      ? "manual-conflict"
                      : "possible-duplicate",
              });
          } else estimated[action ?? "create"] += 1;
        }
        return {
          externalId: resource.externalId,
          kind: resource.kind,
          name: resource.name,
          currency: resource.currency,
          balance: resource.balance,
          balanceAt: resource.balanceAt,
          providerUpdatedAt: resource.providerUpdatedAt,
          transactions: resource.transactions.filter(
            (t) => t.status === "posted",
          ).length,
          pending: resource.transactions.filter((t) => t.status === "pending")
            .length,
          from: dates[0] ?? null,
          to: dates.at(-1) ?? null,
          partial: resource.partial,
          terms: resource.terms ?? null,
          count: 1,
          ...placeOf(resource),
          estimated,
        };
      });
      const invested = resources.filter((r) => r.kind === "investment");
      const inReais = invested.filter((r) => r.currency === "BRL");
      const positions = inReais.length ? inReais : invested;
      const first = positions[0];
      const known = positions.flatMap((r) => (r.balance ? [r.balance] : []));
      const group = first && {
        ...first,
        externalId: investmentsGroup,
        name: connection.institutionName,
        count: positions.length,
        localId: positions.find((r) => r.localId)?.localId ?? null,
        candidates: positions.some((r) => r.localId) ? [] : first.candidates,
        balance: known.length
          ? known
              .reduce((sum, value) => sum.plus(value), new Money(0))
              .toFixed(2)
          : null,
        transactions: positions.reduce((sum, r) => sum + r.transactions, 0),
        pending: 0,
        from: positions.flatMap((r) => r.from ?? []).sort()[0] ?? null,
        to:
          positions
            .flatMap((r) => r.to ?? [])
            .sort()
            .at(-1) ?? null,
        partial: positions.some((r) => r.partial),
        estimated: positions.reduce(
          (sum, r) => ({
            create: sum.create + r.estimated.create,
            update: sum.update + r.estimated.update,
            duplicates: sum.duplicates + r.estimated.duplicates,
            review: sum.review + r.estimated.review,
          }),
          { create: 0, update: 0, duplicates: 0, review: 0 },
        ),
      };
      return {
        id,
        revision: preview.revision,
        queriedAt: preview.queriedAt,
        status: connection.status,
        warnings: preview.warnings,
        resources: [
          ...resources.filter((r) => r.kind !== "investment"),
          ...(group ? [group] : []),
        ],
        issues,
      };
    });
  }
  async confirm(session: string | undefined, id: string, input: unknown) {
    const parsed = confirmSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.lock<FinanceResult>(
      session,
      async ({ read, save, provider }) => {
        const state = await read(),
          connection = this.find(state, id);
        if (connection.confirmedAt) {
          if (
            connection.preview?.revision === parsed.data.revision &&
            connection.lastResult
          )
            return connection.lastResult;
          throw new ApplicationFailure("conflict");
        }
        if (
          !connection.preview ||
          connection.preview.revision !== parsed.data.revision ||
          connection.status !== "authorised"
        )
          throw new ApplicationFailure("conflict");
        if (
          Date.parse(this.runtime.now()) -
            Date.parse(connection.preview.queriedAt) >
          30 * 60 * 1000
        )
          throw new ApplicationFailure("conflict");
        const consent = await (await provider()).consent(connection.externalId);
        if (consent.externalId !== connection.externalId)
          throw new FinanceFailure("invalid-response");
        Object.assign(connection, consent);
        await save(state);
        if (consent.status !== "authorised")
          throw new ApplicationFailure("conflict");
        const available = connection.preview.resources;
        const selections = parsed.data.selections
          .flatMap((selection) =>
            selection.externalId === investmentsGroup
              ? available
                  .filter(
                    (r) => r.kind === "investment" && r.currency === "BRL",
                  )
                  .map((r) => ({ ...selection, externalId: r.externalId }))
              : [selection],
          )
          .map((selection) => {
            // The bank's own days are used unless the person gave others.
            const terms = available.find(
              (r) => r.externalId === selection.externalId,
            )?.terms;
            return {
              ...selection,
              closingDay: selection.closingDay ?? terms?.closingDay,
              dueDay: selection.dueDay ?? terms?.dueDay,
            };
          });
        if (!selections.length) throw new ApplicationFailure("invalid");
        // Validate every selection before writing any financial record.
        for (const selection of selections) {
          const resource = connection.preview.resources.find(
            (r) => r.externalId === selection.externalId,
          );
          if (!resource || resource.currency !== "BRL")
            throw new ApplicationFailure("invalid");
          if (
            selection.create &&
            resource.kind === "card" &&
            (!selection.closingDay || !selection.dueDay)
          )
            throw new ApplicationFailure("invalid");
          if (selection.localId) {
            const local =
              resource.kind === "card"
                ? await this.services.cards.get(session, selection.localId)
                : await this.services.accounts.get(session, selection.localId);
            if (
              local.currency !== resource.currency ||
              local.archived ||
              (resource.kind === "investment" &&
                "type" in local &&
                local.type !== "investment")
            )
              throw new ApplicationFailure("invalid");
            const linked =
              resource.kind !== "investment" &&
              (state.connections.some(
                (c) =>
                  c.status !== "revoked" &&
                  c.selections.some(
                    (s) =>
                      s.localId === selection.localId &&
                      s.externalId !== selection.externalId,
                  ),
              ) ||
                selections.some(
                  (s) => s !== selection && s.localId === selection.localId,
                ));
            if (linked) throw new ApplicationFailure("conflict");
          }
        }
        const result = emptyResult();
        // Persist confirmed intent before materialization; retries use stable request IDs/bindings.
        for (const selection of selections) {
          const resource = connection.preview.resources.find(
            (r) => r.externalId === selection.externalId,
          )!;
          let localId = selection.localId;
          if (!localId) {
            const reference = `${connection.id}:${resource.externalId}`;
            if (resource.kind === "card")
              localId = (
                await this.services.cards.create(
                  session,
                  {
                    nickname: recordName(connection, resource),
                    institutionId: catalogInstitution(connection, resource),
                    last4: null,
                    product: resource.name,
                    closingDay: selection.closingDay,
                    dueDay: selection.dueDay,
                    creditLimit:
                      resource.creditLimit &&
                      new Money(resource.creditLimit).gt(0)
                        ? new Money(resource.creditLimit).toFixed(2)
                        : null,
                    payAccountId: null,
                    currency: "BRL",
                  },
                  reference,
                )
              ).id;
            else {
              const investment = resource.kind === "investment";
              const shared = connection.selections.find(
                (item) => investment && item.kind === "investment",
              );
              localId =
                shared?.localId ??
                (
                  await this.services.accounts.create(
                    session,
                    {
                      nickname: recordName(connection, resource),
                      institutionId: catalogInstitution(connection, resource),
                      type: investment ? "investment" : "checking",
                      currency: "BRL",
                      favorite: false,
                    },
                    this.runtime.referenceId(
                      investment
                        ? `${connection.id}:${investmentsGroup}`
                        : reference,
                    ),
                  )
                ).id;
              if (shared) result.created -= 1;
            }
            result.created += 1;
          } else result.associated += 1;
          connection.selections.push({
            externalId: resource.externalId,
            localId,
            kind: resource.kind,
          });
        }
        connection.confirmedAt = this.runtime.now();
        await save(state);
        await this.apply(session, connection, result);
        await save(state);
        return result;
      },
    );
  }
  private async apply(
    session: string | undefined,
    connection: FinanceConnection,
    result = emptyResult(),
  ) {
    const preview = connection.preview!;
    // Something bought after the confirmation joins the account that already holds the others.
    const invested = connection.selections.find((s) => s.kind === "investment");
    if (invested)
      for (const resource of preview.resources)
        if (
          resource.kind === "investment" &&
          resource.currency === "BRL" &&
          !connection.selections.some(
            (s) => s.externalId === resource.externalId,
          )
        )
          connection.selections.push({
            externalId: resource.externalId,
            localId: invested.localId,
            kind: "investment",
          });
    await this.recognizeInstitution(session, connection);
    const categories = preview.resources.some((r) =>
      r.transactions.some((t) => t.category),
    )
      ? await this.services.ledger.categoriesForImport(session)
      : {};
    // A card purchase is an expense like any other: the person's rules come first there too.
    const rules = await this.services.ledger.rules(session);
    const cardCategoryOf = (t: FinanceTransaction) =>
      matchingRule(rules, {
        kind: "expense",
        description: t.description,
        payee: t.payee ?? "",
        accountId: "",
      })?.setCategoryId ?? categoryOf(t);
    let entries = 0;
    const categoryOf = (t: FinanceTransaction) =>
      (t.category && categories[t.category]) || null;
    // Accounts come first: a card looks there for the outflows that paid it.
    for (const selection of [...connection.selections].sort(
      (a, b) => order[a.kind] - order[b.kind],
    )) {
      const resource = preview.resources.find(
        (r) => r.externalId === selection.externalId,
      );
      if (!resource) {
        result.partial = true;
        continue;
      }
      try {
        if (resource.kind === "investment") {
          const date = positionDay(resource, preview.queriedAt);
          const positionAvailable = resource.quantity !== null && !!date;
          const reference = `${connection.id}:${resource.externalId}`;
          const assets = await this.services.investments.assets(session);
          const asset =
            assets.find((a) => a.connectionReference === reference) ??
            (resource.ticker
              ? assets.find((a) => a.ticker === resource.ticker && !a.archived)
              : undefined) ??
            (await this.services.investments.createAsset(
              session,
              {
                name: resource.name,
                ticker: resource.ticker,
                assetClass:
                  resource.assetClass === "stock"
                    ? "stock"
                    : resource.assetClass === "fund"
                      ? "fund"
                      : "other",
                listed: !!resource.ticker,
                currency: "BRL",
              },
              reference,
            ));
          if (positionAvailable) {
            result[
              await this.services.investments.importConnectedPosition(
                session,
                {
                  assetId: asset.id,
                  accountId: selection.localId,
                  effectiveDate: date,
                  quantity: resource.quantity,
                  costTotal: null,
                  cause: "unspecified",
                  note: "",
                },
                `${reference}:${date}`,
              )
            ] += 1;
            const quantity = new Money(resource.quantity!);
            const price = quantity.isZero()
              ? null
              : resource.balance !== null
                ? new Money(resource.balance).div(quantity)
                : resource.unitPrice !== null
                  ? new Money(resource.unitPrice)
                  : null;
            // The value the institution reports, so the position is worth something here too.
            if (price?.toDecimalPlaces(6).gt(0))
              await this.services.investments.importConnectedQuote(session, {
                assetId: asset.id,
                date,
                price: price.toDecimalPlaces(6).toFixed(),
              });
          } else {
            result.review += 1;
            result.partial = true;
          }
          for (const transaction of [...resource.transactions].sort((a, b) =>
            a.date.localeCompare(b.date),
          )) {
            const operation = transaction.investment;
            if (
              transaction.review ||
              !operation?.type ||
              !operation.quantity ||
              !operation.unitPrice ||
              operation.costs === null ||
              !day.safeParse(transaction.date).success
            ) {
              result.review += 1;
              continue;
            }
            try {
              result[
                await this.services.investments.importConnectedOperation(
                  session,
                  {
                    assetId: asset.id,
                    accountId: selection.localId,
                    type: operation.type,
                    date: transaction.date,
                    quantity: operation.quantity,
                    unitPrice: operation.unitPrice,
                    costs: operation.costs,
                    note: "",
                    recordQuote: false,
                  },
                  `${reference}:${transaction.externalId}`,
                )
              ] += 1;
            } catch (error) {
              if (
                isApplicationFailure(error) &&
                [
                  "forbidden",
                  "unauthenticated",
                  "passwordChangeRequired",
                ].includes(error.code)
              )
                throw error;
              result.review += 1;
            }
          }
          continue;
        }
        const lines = resource.transactions.filter(usable);
        result.review += resource.transactions.length - lines.length;
        const idOf = (t: FinanceTransaction) =>
          `${connection.id}:${resource.externalId}:${t.externalId}`;
        const outcomes =
          resource.kind === "card"
            ? await this.applyCard(
                session,
                selection.localId,
                resource,
                lines,
                idOf,
                cardCategoryOf,
              )
            : await this.services.ledger.importConnected(
                session,
                lines.map((transaction) => {
                  const externalId = idOf(transaction);
                  return {
                    requestId: this.runtime.referenceId(externalId),
                    externalId,
                    connectionId: connection.id,
                    institutionId: connection.institutionId,
                    resourceId: resource.externalId,
                    consultedAt: preview.queriedAt,
                    suggestedCategoryId: categoryOf(transaction),
                    bankCategory: transaction.categoryHint,
                    statement: transaction.statement,
                    method: transaction.method,
                    details: {
                      ...movementOf(
                        transaction,
                        selection.localId,
                        invested?.localId ?? null,
                      ),
                      amount: transaction.amount,
                      currency: "BRL" as const,
                      date: transaction.date,
                      description: transaction.description,
                      payee: transaction.payee ?? "",
                      notes: "",
                      categoryId: null,
                      tagIds: [],
                      status: transaction.status,
                    },
                  };
                }),
              );
        for (const outcome of outcomes) result[outcome] += 1;
        entries += outcomes.filter((outcome) => outcome === "created").length;
        if (resource.kind === "account" && resource.balance !== null)
          await this.services.balances.openConnected(
            session,
            selection.localId,
            new Money(resource.balance).toFixed(2),
          );
      } catch (error) {
        if (
          isApplicationFailure(error) &&
          ["forbidden", "unauthenticated", "passwordChangeRequired"].includes(
            error.code,
          )
        )
          throw error;
        result.failed += 1;
        // Positions share one account, so its name appears once.
        result.failedNames = [
          ...new Set([
            ...(result.failedNames ?? []),
            recordName(connection, resource),
          ]),
        ];
        result.partial = true;
      }
    }
    result.partial ||=
      connection.partial || connection.awaitingResources || result.review > 0;
    connection.lastResult = result;
    connection.nextSyncAt = new Date(
      Date.parse(this.runtime.now()) + 3 * 60 * 60 * 1000,
    ).toISOString();
    connection.runs.push({
      at: this.runtime.now(),
      result: structuredClone(result),
      entries,
    });
    connection.runs = connection.runs.slice(-100);
  }
  /**
   * Accounts and cards that an earlier import created without a bank get the one their name states.
   * A record the person already edited keeps what it has, a missing bank included.
   */
  private async recognizeInstitution(
    session: string | undefined,
    connection: FinanceConnection,
  ) {
    const accounts = await this.services.accounts.list(session);
    const cards = await this.services.cards.list(session);
    for (const { externalId, localId, kind } of connection.selections) {
      const resource = connection.preview!.resources.find(
        (r) => r.externalId === externalId,
      );
      const institutionId =
        resource && catalogInstitution(connection, resource);
      if (!institutionId) continue;
      const untouched = (record: {
        id: string;
        nickname: string;
        institutionId: string | null;
        archived: boolean;
      }) =>
        record.id === localId &&
        !record.archived &&
        record.institutionId === null &&
        record.nickname === recordName(connection, resource);
      try {
        if (kind === "card") {
          const card = cards.find(untouched);
          if (!card || card.version > 1) continue;
          const { nickname, last4, product, closingDay, dueDay } = card;
          const { creditLimit, payAccountId, currency } = card;
          await this.services.cards.update(session, card.id, {
            action: "edit",
            version: card.version,
            details: {
              nickname,
              institutionId,
              last4,
              product,
              closingDay,
              dueDay,
              creditLimit,
              payAccountId,
              currency,
            },
          });
        } else {
          const index = accounts.findIndex(untouched);
          const account = accounts[index];
          if (!account || account.version > 1) continue;
          const { nickname, type, currency, favorite, maskedIdentifier } =
            account;
          // Positions share one account: the next one finds it already named.
          accounts[index] = await this.services.accounts.update(
            session,
            account.id,
            account.version,
            {
              nickname,
              institutionId,
              type,
              currency,
              favorite,
              maskedIdentifier,
            },
          );
        }
      } catch (error) {
        // Edited meanwhile: the person's version stays.
        if (!isApplicationFailure(error) || error.code !== "conflict")
          throw error;
      }
    }
  }
  private async applyCard(
    session: string | undefined,
    cardId: string,
    resource: FinanceResource,
    lines: readonly (FinanceTransaction & { amount: string })[],
    idOf: (transaction: FinanceTransaction) => string,
    categoryOf: (transaction: FinanceTransaction) => string | null,
  ) {
    const card = await this.services.cards.get(session, cardId);
    const isPayment = (t: FinanceTransaction) => t.role === "invoice-payment";
    const { payments, until } = settledCycles(
      card,
      (resource.bills ?? []).map(({ dueMonth, closing, total }) => ({
        cycle: cycleDueIn(card, dueMonth),
        closing,
        total,
      })),
      lines
        .filter((t) => isPayment(t))
        .map((t) => ({
          externalId: idOf(t),
          date: t.date,
          amount: new Money(t.amount).toFixed(2),
          description: t.description,
        })),
    );
    const settled = await this.services.ledger.settleConnectedPayments(
      session,
      { cardId, payments },
    );
    const charges = lines.filter((t) => !isPayment(t));
    const placed = charges.flatMap((t) => {
      const cycle = unplaced("card", t) ? null : cycleOf(card, t);
      return cycle ? [{ t, cycle }] : [];
    });
    const outcomes = await this.services.cards.importConnectedStatement(
      session,
      cardId,
      {
        settled,
        complete: !resource.partial,
        settledUntil: until,
        lines: [
          ...placed.map(({ t, cycle }) => ({
            externalId: idOf(t),
            date: t.date,
            description: t.description,
            amount: t.amount,
            credit: t.credit,
            provisional: t.status === "pending",
            cycle,
            categoryId: categoryOf(t),
            bankCategory: t.categoryHint,
            installments: t.credit ? 1 : t.installments,
            installmentNumber: t.credit ? null : t.installmentNumber,
          })),
          ...payments
            .filter((payment) => !settled.includes(payment.externalId))
            .map((payment) => ({
              ...payment,
              credit: true,
              settlement: true,
              installments: 1,
              installmentNumber: null,
            })),
        ],
      },
    );
    return [
      ...outcomes,
      ...charges.slice(placed.length).map(() => "review" as const),
      ...settled.map(() => "duplicates" as const),
    ];
  }
  async sync(session: string | undefined, id: string) {
    return this.lock<FinanceResult>(
      session,
      async ({ read, save, provider }) => {
        const state = await read(),
          connection = this.find(state, id);
        if (!connection.confirmedAt || connection.status === "revoked")
          throw new ApplicationFailure("conflict");
        const connector = await provider();
        try {
          await this.collect(connector, connection, () => save(state));
        } catch (error) {
          if (error instanceof FinanceFailure) {
            const result = { ...emptyResult(), failed: 1, partial: true };
            connection.lastResult = result;
            connection.runs.push({ at: this.runtime.now(), result });
            connection.runs = connection.runs.slice(-100);
            connection.nextSyncAt = new Date(
              Date.parse(this.runtime.now()) +
                Math.max(10800, error.retryAfterSeconds ?? 0) * 1000,
            ).toISOString();
            await save(state);
          }
          throw error;
        }
        await save(state);
        await this.apply(session, connection);
        await save(state);
        return connection.lastResult!;
      },
    );
  }
  async runDue(session: string | undefined) {
    const context = await this.access.authorize(session, "accounts:read");
    const keys = await this.keys.status(context);
    if (!keys || keys.refusedAt) return;
    const state = await this.repository.read(context);
    for (const { id, confirmedAt, status, nextSyncAt } of state.connections) {
      if (
        !confirmedAt ||
        status !== "authorised" ||
        (nextSyncAt && nextSyncAt > this.runtime.now())
      )
        continue;
      try {
        await this.sync(session, id);
      } catch (error) {
        if (
          !isApplicationFailure(error) ||
          !["serviceUnavailable", "conflict"].includes(error.code)
        )
          throw error;
      }
    }
  }
  /** Stops reading here. The bank stays in the person's Pluggy account, which only they can undo. */
  async revoke(session: string | undefined, id: string) {
    return this.lock(session, async ({ read, save }) => {
      const state = await read(),
        connection = this.find(state, id);
      if (connection.status === "revoked") return { id, status: "revoked" };
      connection.status = "revoked";
      connection.nextSyncAt = null;
      connection.since = firstDay(connection);
      connection.preview = null;
      connection.collection = null;
      await save(state);
      return { id, status: "revoked" };
    });
  }
}
