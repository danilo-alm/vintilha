import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { AccountRepository } from "@/modules/accounts/application/accounts";
import type { Balances } from "@/modules/balances/application/balances";
import type { Cards } from "@/modules/cards/application/cards";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  debtSchedule,
  operationTotal,
  performance,
  positionsAt,
  twr,
  unitPriceOf,
  valuationPoints,
  type CorporateEvent,
  type Operation,
} from "../domain/performance";
import { linesFromCsvRows } from "../domain/operations-import";
import {
  differences,
  holdings,
  incomeView,
  netWorth,
  qty,
  quoteSources,
  type Asset,
  type Declaration,
  type Income,
  type NetWorthItem,
  type Quote,
} from "../domain/portfolio";
import {
  assetChangeSchema,
  assetDetailsSchema,
  dateQuerySchema,
  declarationChangeSchema,
  declarationDetailsSchema,
  eventDetailsSchema,
  operationChangeSchema,
  operationDetailsSchema,
  incomeActionSchema,
  incomeDetailsSchema,
  netWorthChangeSchema,
  netWorthDetailsSchema,
  manualQuoteDetailsSchema,
  price,
  quoteChangeSchema,
} from "../contracts/validation";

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
function priced<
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

export interface InvestmentsState {
  assets: Asset[];
  declarations: Declaration[];
  quotes: Quote[];
  incomes: Income[];
  items: NetWorthItem[];
  operations: Operation[];
  events: CorporateEvent[];
}
export interface InvestmentsRepository {
  read(context: AccessContext): Promise<InvestmentsState>;
  change<T>(
    context: AccessContext,
    change: (state: InvestmentsState) => T,
  ): Promise<T>;
}
export interface InvestmentsRuntime {
  id(): string;
  today(): string;
  now(): string;
}
export class Investments {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: InvestmentsRepository,
    private readonly accounts: AccountRepository,
    private readonly ledgerRepository: LedgerRepository,
    private readonly balances: Balances,
    private readonly cards: Cards,
    private readonly runtime: InvestmentsRuntime,
  ) {}
  private async state(session: string | undefined) {
    const context = await this.access.authorize(session, "investments:read");
    return this.repository.read(context);
  }
  private async investmentAccount(
    session: string | undefined,
    id: string | null,
    required = true,
  ) {
    if (!id) {
      if (required) throw new ApplicationFailure("invalid");
      return;
    }
    const context = await this.access.authorize(session, "accounts:read");
    const account = await this.accounts.find(context, id);
    if (!account) throw new ApplicationFailure("notFound");
    // Positions live in brokerage/investment accounts, never in a plain checking account.
    if (required && account.type !== "investment")
      throw new ApplicationFailure("invalid");
  }

  // ---- assets ----
  async assets(session: string | undefined) {
    return (await this.state(session)).assets;
  }
  async createAsset(
    session: string | undefined,
    input: unknown,
    connectionReference?: string,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = assetDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      if (connectionReference) {
        const existing = state.assets.find(
          (a) => a.connectionReference === connectionReference,
        );
        if (existing) return existing;
      }
      if (state.assets.length >= 500) throw new ApplicationFailure("capacity");
      const duplicate =
        parsed.data.ticker &&
        state.assets.some(
          (a) => !a.archived && a.ticker === parsed.data.ticker,
        );
      if (duplicate) throw new ApplicationFailure("conflict");
      const asset: Asset = {
        ...parsed.data,
        ...(connectionReference ? { connectionReference } : {}),
        id: this.runtime.id(),
        version: 0,
        archived: false,
      };
      state.assets.push(asset);
      return asset;
    });
  }
  async changeAsset(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = assetChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) => {
      const asset = state.assets.find((item) => item.id === id);
      if (!asset) throw new ApplicationFailure("notFound");
      if (asset.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") {
        if (
          change.details.ticker &&
          state.assets.some(
            (a) =>
              a.id !== id && !a.archived && a.ticker === change.details.ticker,
          )
        )
          throw new ApplicationFailure("conflict");
        Object.assign(asset, change.details);
      } else asset.archived = change.archived;
      return asset;
    });
  }

  // ---- position declarations ----
  async declare(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = declarationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const details = parsed.data;
    await this.investmentAccount(session, details.accountId);
    return this.repository.change(context, (state) => {
      const asset = state.assets.find((a) => a.id === details.assetId);
      if (!asset || asset.archived) throw new ApplicationFailure("notFound");
      const same = state.declarations.find(
        (d) =>
          d.accountId === details.accountId &&
          d.assetId === details.assetId &&
          d.effectiveDate === details.effectiveDate,
      );
      // Declaring the same position for the same day again is a revision, never a second photo.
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
        id: this.runtime.id(),
        version: 0,
        registeredAt: this.runtime.now(),
        history: [],
      };
      state.declarations.push(declaration);
      return { declaration, unchanged: false as const };
    });
  }
  /** Provider position is a dated declaration, never a fabricated buy or zero balance. */
  async importConnectedPosition(
    session: string | undefined,
    input: unknown,
    externalId: string,
  ): Promise<"created" | "updated" | "duplicates" | "review"> {
    const parsed = declarationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const details = parsed.data;
    await this.investmentAccount(session, details.accountId);
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) => {
      if (!state.assets.some((a) => a.id === details.assetId && !a.archived))
        throw new ApplicationFailure("notFound");
      const existing = state.declarations.find(
        (d) => d.externalId === externalId,
      );
      if (existing) {
        if (
          existing.accountId !== details.accountId ||
          existing.assetId !== details.assetId ||
          existing.history.length
        )
          return "review";
        if (existing.quantity === details.quantity) return "duplicates";
        // Source corrections are reviewable too: never silently revise a registered position.
        return "review";
      }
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
        id: this.runtime.id(),
        version: 0,
        externalId,
        registeredAt: this.runtime.now(),
        history: [],
      });
      return "created";
    });
  }
  async reviseDeclaration(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = declarationChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, details } = parsed.data;
    await this.investmentAccount(session, details.accountId);
    return this.repository.change(context, (state) => {
      const found = state.declarations.find((d) => d.id === id);
      if (!found) throw new ApplicationFailure("notFound");
      if (found.version !== version) throw new ApplicationFailure("conflict");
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
      // The previous version stays in the audit trail and dependent incomes are flagged by view.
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
      Object.assign(found, details, { registeredAt: this.runtime.now() });
      return found;
    });
  }

  // ---- quotes ----
  async addQuote(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = manualQuoteDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      if (!state.assets.some((a) => a.id === parsed.data.assetId))
        throw new ApplicationFailure("notFound");
      if (
        state.quotes.some(
          (q) =>
            q.assetId === parsed.data.assetId && q.date === parsed.data.date,
        )
      )
        throw new ApplicationFailure("conflict");
      if (state.quotes.length >= 20000)
        throw new ApplicationFailure("capacity");
      const quote: Quote = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
      };
      state.quotes.push(quote);
      return quote;
    });
  }
  async reviseQuote(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = quoteChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      const quote = state.quotes.find((q) => q.id === id);
      if (!quote) throw new ApplicationFailure("notFound");
      if (quote.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      if (parsed.data.details.assetId !== quote.assetId)
        throw new ApplicationFailure("invalid");
      // "delayed" belongs to the recorded market price: changing its day or price makes it the
      // person's own figure, which must then say so with another nature.
      if (
        parsed.data.details.nature === "delayed" &&
        (quote.nature !== "delayed" ||
          quote.date !== parsed.data.details.date ||
          !qty(quote.price).eq(parsed.data.details.price))
      )
        throw new ApplicationFailure("invalid");
      if (
        state.quotes.some(
          (q) =>
            q.id !== id &&
            q.assetId === quote.assetId &&
            q.date === parsed.data.details.date,
        )
      )
        throw new ApplicationFailure("conflict");
      Object.assign(quote, parsed.data.details);
      return quote;
    });
  }

  // ---- income events ----
  async addIncome(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = incomeDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.accountId, false);
    return this.repository.change(context, (state) => {
      if (!state.assets.some((a) => a.id === parsed.data.assetId))
        throw new ApplicationFailure("notFound");
      if (state.incomes.length >= 5000)
        throw new ApplicationFailure("capacity");
      const income: Income = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        ledgerEntryId: null,
      };
      state.incomes.push(income);
      return income;
    });
  }
  async changeIncome(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = incomeActionSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    if (change.action === "edit")
      await this.investmentAccount(session, change.details.accountId, false);
    let entry: { kind: string; status: string } | undefined;
    if (change.action === "link") {
      const ledgerContext = await this.access.authorize(session, "ledger:read");
      const { entries } = await this.ledgerRepository.readLedger(ledgerContext);
      entry = entries.find((e) => e.id === change.entryId);
      if (!entry) throw new ApplicationFailure("notFound");
    }
    return this.repository.change(context, (state) => {
      const income = state.incomes.find((i) => i.id === id);
      if (!income) throw new ApplicationFailure("notFound");
      if (income.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") {
        if (change.details.assetId !== income.assetId)
          throw new ApplicationFailure("invalid");
        Object.assign(income, change.details);
      } else if (change.action === "link") {
        // One credit realizes one event: it is never linked twice and never becomes new income.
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
    });
  }

  // ---- net worth items ----
  async createItem(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = netWorthDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      if (state.items.length >= 500) throw new ApplicationFailure("capacity");
      const item: NetWorthItem = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
        archived: false,
        history: [],
      };
      state.items.push(item);
      return item;
    });
  }
  async changeItem(session: string | undefined, id: string, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = netWorthChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const change = parsed.data;
    return this.repository.change(context, (state) => {
      const item = state.items.find((i) => i.id === id);
      if (!item) throw new ApplicationFailure("notFound");
      if (item.version !== change.version)
        throw new ApplicationFailure("conflict");
      if (change.action === "edit") {
        if (change.details.side !== item.side)
          throw new ApplicationFailure("invalid");
        // A new valuation keeps the previous one in the item's history.
        if (
          change.details.value !== item.value ||
          change.details.valueDate !== item.valueDate
        )
          item.history.push({
            date: item.valueDate,
            value: item.value,
            recordedAt: this.runtime.now(),
          });
        Object.assign(item, change.details);
      } else item.archived = change.archived;
      return item;
    });
  }

  // ---- views ----
  /** The portfolio screen receives only the records and totals it renders. */
  async home(session: string | undefined) {
    const view = await this.portfolio(session);
    const series = await this.series(session);
    return {
      view: {
        date: view.date,
        assets: view.assets.map(
          ({ id, name, ticker, assetClass, archived }) => ({
            id,
            name,
            ticker,
            assetClass,
            archived,
          }),
        ),
        holdings: view.holdings.map(
          ({
            assetId,
            quantity,
            price,
            priceStale,
            value,
            knownCost,
            unrealized,
          }) => ({
            assetId,
            quantity,
            price: price
              ? { value: price.value, date: price.date, nature: price.nature }
              : null,
            priceStale,
            value,
            knownCost,
            unrealized,
          }),
        ),
        total: view.total,
        unrealized: view.unrealized,
        realized: view.realized,
        incomeReceived: view.incomeReceived,
        partial: view.partial,
        withoutPriceCount: view.withoutPrice.length,
        performance: {
          twr: view.performance.twr,
          xirr: view.performance.xirr,
          firstFlowDate:
            view.performance.flows.map((flow) => flow.date).sort()[0] ?? null,
        },
        allocation: view.allocation,
      },
      series,
    };
  }

  /** The net worth screen omits archived items and valuation histories from its response. */
  async netWorthPage(session: string | undefined) {
    const view = await this.netWorth(session);
    const series = await this.netWorthSeries(session);
    return {
      view: {
        date: view.date,
        result: {
          cash: view.result.cash,
          investments: view.result.investments,
          otherAssets: view.result.otherAssets,
          liabilities: view.result.liabilities,
          total: view.result.total,
          limitations: view.result.limitations,
          hasOverlaps: view.result.overlaps.length > 0,
        },
        cardDebt: view.cardDebt,
        items: view.items
          .filter((item) => !item.archived)
          .map(
            ({
              id,
              version,
              archived,
              side,
              kind,
              name,
              value,
              valueDate,
              principal,
              note,
              debt,
            }) => ({
              id,
              version,
              archived,
              side,
              kind,
              name,
              value,
              valueDate,
              principal,
              note,
              debt,
            }),
          ),
        debts: view.debts.map(({ id, schedule }) => ({ id, schedule })),
      },
      series,
    };
  }

  async portfolio(session: string | undefined, input: unknown = {}) {
    const parsed = dateQuerySchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const date = parsed.data.date ?? this.runtime.today();
    const state = await this.state(session);
    const active = state.assets.filter((a) => !a.archived);
    const positions = positionsAt(
      state.declarations,
      state.operations,
      state.events,
      date,
    );
    const list = holdings(active, positions.declarations, state.quotes, date);
    const known = list.filter((h) => h.value !== null);
    const total = known.reduce((s, h) => s.plus(h.value!), new Money(0));
    const costKnown = list.filter((h) => h.knownCost !== null);
    return {
      date,
      assets: state.assets,
      holdings: list,
      total: known.length ? total.toFixed(2) : null,
      // Only subtotals of what has a price: nothing is valued at zero.
      withoutPrice: list.filter((h) => h.value === null).map((h) => h.assetId),
      partial: known.length !== list.length,
      unrealized:
        costKnown.length === list.length &&
        known.length === list.length &&
        list.length
          ? known
              .reduce((s, h) => s.plus(h.unrealized!), new Money(0))
              .toFixed(2)
          : null,
      incomeReceived: this.receivedIncome(state, date.slice(0, 4)),
      realized: positions.realized,
      performance: {
        ...performance(
          state.operations,
          state.incomes,
          known.length === list.length && list.length ? total.toFixed(2) : null,
          date,
        ),
        twr: (() => {
          const points = valuationPoints(
            state.operations,
            state.declarations,
            state.events,
            state.quotes,
            date,
          );
          return points ? twr(points) : null;
        })(),
      },
      allocation: this.allocation(active, known),
    };
  }
  /** Share of what has a known value; assets without a price stay out and are reported apart. */
  private allocation(
    assets: readonly Asset[],
    known: readonly { assetId: string; value: string | null }[],
  ) {
    const buckets = new Map<string, InstanceType<typeof Money>>();
    for (const holding of known) {
      const asset = assets.find((a) => a.id === holding.assetId);
      if (!asset) continue;
      buckets.set(
        asset.assetClass,
        (buckets.get(asset.assetClass) ?? new Money(0)).plus(holding.value!),
      );
    }
    return [...buckets.entries()]
      .map(([assetClass, value]) => ({ assetClass, value: value.toFixed(2) }))
      .sort((a, b) => new Money(b.value).comparedTo(a.value));
  }
  /** Value of the portfolio at each month end, from declared and operated positions. */
  async series(session: string | undefined, months = 12) {
    const state = await this.state(session);
    const today = this.runtime.today();
    const active = state.assets.filter((a) => !a.archived);
    return monthEnds(today, months).map((date) => {
      const list = holdings(
        active,
        positionsAt(state.declarations, state.operations, state.events, date)
          .declarations,
        state.quotes,
        date,
      );
      const known = list.filter((h) => h.value !== null);
      return {
        date,
        value: known.length
          ? known
              .reduce((sum, h) => sum.plus(h.value!), new Money(0))
              .toFixed(2)
          : null,
        partial: known.length !== list.length,
      };
    });
  }
  /** Net worth at each month end. A figure unknown on that date stays out and is flagged. */
  async netWorthSeries(session: string | undefined, months = 12) {
    const state = await this.state(session);
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = (await this.accounts.list(accountContext)).filter(
      (a) => !a.archived,
    );
    const { cards } = await this.cards.allInvoices(session);
    const active = state.assets.filter((a) => !a.archived);
    const today = this.runtime.today();
    const dates = monthEnds(today, months);
    const balancesByDate = await this.balances.balancesOn(session, dates);
    return dates.map((date) => {
      const balances = balancesByDate.get(date) ?? [];
      const list = holdings(
        active,
        positionsAt(state.declarations, state.operations, state.events, date)
          .declarations,
        state.quotes,
        date,
      );
      const cardDebt = cards
        .flatMap(({ invoices }) => invoices)
        .filter((invoice) => invoice.closing <= date)
        .reduce((sum, invoice) => {
          const paid = invoice.payments
            .filter((payment) => payment.date <= date)
            .reduce((s, payment) => s.plus(payment.amount), new Money(0));
          const owed = new Money(invoice.total).minus(paid);
          return owed.gt(0) ? sum.plus(owed) : sum;
        }, new Money(0))
        .toFixed(2);
      const items = state.items
        .map((item) => {
          const values = [
            ...item.history.map((h) => ({ date: h.date, value: h.value })),
            { date: item.valueDate, value: item.value },
          ]
            .filter((h) => h.date <= date)
            .sort((a, b) => b.date.localeCompare(a.date));
          return values[0] ? { ...item, value: values[0].value } : null;
        })
        .filter((item): item is NetWorthItem => !!item);
      const result = netWorth({
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.nickname,
          type: a.type,
          balance:
            balances.find((b) => b.accountId === a.id)?.presentation ?? null,
        })),
        holdings: list,
        accountsWithPositions: new Set(
          list.flatMap((h) => h.accounts.map((a) => a.accountId)),
        ),
        items,
        cardDebt,
      });
      return { date, ...result };
    });
  }
  private receivedIncome(state: InvestmentsState, year: string) {
    return state.incomes
      .filter((i) => i.status === "received" && i.date.startsWith(year))
      .reduce((sum, i) => {
        const view = incomeView(i);
        return view.total ? sum.plus(view.total) : sum;
      }, new Money(0))
      .toFixed(2);
  }
  async asset(session: string | undefined, id: string) {
    const state = await this.state(session);
    const asset = state.assets.find((a) => a.id === id);
    if (!asset) throw new ApplicationFailure("notFound");
    const declarations = state.declarations
      .filter((d) => d.assetId === id)
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
    const diff = differences(state.declarations);
    return {
      asset,
      declarations: declarations.map((d) => ({
        ...d,
        difference: diff.get(d.id) ?? null,
      })),
      quotes: state.quotes
        .filter((q) => q.assetId === id)
        .sort((a, b) => b.date.localeCompare(a.date)),
      incomes: state.incomes
        .filter((i) => i.assetId === id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((income) => {
          const view = incomeView(income);
          // The quantity that earned the event may no longer match history after a retroactive fix.
          const dated = income.rightsDate
            ? state.declarations
                .filter(
                  (d) =>
                    d.assetId === id &&
                    d.effectiveDate <= income.rightsDate! &&
                    (!income.accountId || d.accountId === income.accountId),
                )
                .sort((a, b) =>
                  b.effectiveDate.localeCompare(a.effectiveDate),
                )[0]
            : undefined;
          return {
            income,
            view,
            positionOnRightsDate: dated?.quantity ?? null,
            ledgerEntryId: income.ledgerEntryId,
          };
        }),
    };
  }
  async netWorth(session: string | undefined) {
    const date = this.runtime.today();
    const state = await this.state(session);
    const accountContext = await this.access.authorize(
      session,
      "accounts:read",
    );
    const accounts = (await this.accounts.list(accountContext)).filter(
      (a) => !a.archived,
    );
    const summaries = await this.balances.summaries(session);
    const { cards } = await this.cards.allInvoices(session);
    const cardDebt = cards
      .flatMap(({ invoices }) => invoices)
      .filter((i) => i.status !== "future" && new Money(i.outstanding).gt(0))
      .reduce((sum, i) => sum.plus(i.outstanding), new Money(0))
      .toFixed(2);
    const list = holdings(
      state.assets.filter((a) => !a.archived),
      positionsAt(state.declarations, state.operations, state.events, date)
        .declarations,
      state.quotes,
      date,
    );
    const result = netWorth({
      accounts: accounts.map((a) => ({
        id: a.id,
        name: a.nickname,
        type: a.type,
        balance:
          summaries.find((s) => s.accountId === a.id)?.presentation ?? null,
      })),
      holdings: list,
      accountsWithPositions: new Set(
        list.flatMap((h) => h.accounts.map((a) => a.accountId)),
      ),
      items: state.items,
      cardDebt,
    });
    return {
      date,
      result,
      cardDebt,
      items: state.items,
      debts: state.items
        .filter(
          (item) => item.side === "liability" && item.debt && !item.archived,
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          nature: item.debt!.nature,
          annualRate: item.debt!.annualRate,
          schedule: debtSchedule(item.debt!),
        })),
    };
  }

  // ---- operations ----
  private quantityAfter(
    state: InvestmentsState,
    operations: readonly Operation[],
    accountId: string,
    assetId: string,
  ) {
    // Every date with a sale must keep the position non-negative after it.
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
  private applyOperation(
    state: InvestmentsState,
    details: Omit<Operation, "id" | "version">,
    replaceId?: string,
  ) {
    if (!state.assets.some((asset) => asset.id === details.assetId))
      throw new ApplicationFailure("notFound");
    const operation: Operation = {
      ...details,
      id: replaceId ?? this.runtime.id(),
      version: 0,
    };
    const next = [
      ...state.operations.filter((item) => item.id !== replaceId),
      operation,
    ];
    if (!this.quantityAfter(state, next, details.accountId, details.assetId))
      throw new ApplicationFailure("invalid");
    // An edit may leave the position it came from: a sale there must still be covered.
    const previous = state.operations.find((item) => item.id === replaceId);
    if (
      previous &&
      !this.quantityAfter(state, next, previous.accountId, previous.assetId)
    )
      throw new ApplicationFailure("invalid");
    return operation;
  }
  private eventsKeepPositions(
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
      this.quantityAfter(
        { ...state, events },
        state.operations,
        accountId,
        assetId,
      ),
    );
  }
  async operations(session: string | undefined, assetId?: string) {
    const state = await this.state(session);
    return state.operations
      .filter((item) => !assetId || item.assetId === assetId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({ ...item, total: operationTotal(item) }));
  }
  /** Validated provider operation; unknown fees/quantities are kept in review by the caller. */
  async importConnectedOperation(
    session: string | undefined,
    input: unknown,
    externalId: string,
  ): Promise<"created" | "duplicates" | "review"> {
    const parsed = operationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.accountId);
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) => {
      const asset = state.assets.find(
        (a) => a.id === parsed.data.assetId && !a.archived,
      );
      if (!asset) throw new ApplicationFailure("notFound");
      const existing = state.operations.find(
        (o) => o.externalId === externalId,
      );
      if (existing)
        return existing.quantity === parsed.data.quantity &&
          existing.unitPrice === parsed.data.unitPrice &&
          existing.costs === parsed.data.costs &&
          existing.date === parsed.data.date
          ? "duplicates"
          : "review";
      if (asset.connectionOperations?.some((o) => o.externalId === externalId))
        return "review";
      if (state.operations.length >= 10000)
        throw new ApplicationFailure("capacity");
      const { recordQuote, ...details } = parsed.data;
      void recordQuote;
      const operation = this.applyOperation(state, {
        ...priced(details),
        source: "import",
        externalId,
      });
      state.operations.push(operation);
      (asset.connectionOperations ??= []).push({
        externalId,
        operationId: operation.id,
      });
      return "created";
    });
  }
  async addOperation(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = operationDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.accountId);
    const { recordQuote, ...details } = parsed.data;
    const { operation, quote } = await this.repository.change(
      context,
      (state) => {
        if (state.operations.length >= 10000)
          throw new ApplicationFailure("capacity");
        const operation = this.applyOperation(state, {
          ...priced(details),
          source: "manual",
        });
        state.operations.push(operation);
        return {
          operation,
          quote: recordQuote ? this.operationQuote(state, operation) : null,
        };
      },
    );
    // Copied only after saving: the store sets the saved version on the record itself.
    return { ...operation, quote };
  }
  /**
   * The price the person typed for an operation, as their manual quote for its day. A day that
   * already has a quote keeps it untouched; the outcome tells the screen which one happened.
   */
  private operationQuote(
    state: InvestmentsState,
    operation: Operation,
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
      id: this.runtime.id(),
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
  async changeOperation(
    session: string | undefined,
    id: string,
    input: unknown,
  ) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = operationChangeSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    await this.investmentAccount(session, parsed.data.details.accountId);
    const changed = await this.repository.change(context, (state) => {
      const current = state.operations.find((item) => item.id === id);
      if (!current) throw new ApplicationFailure("notFound");
      if (current.version !== parsed.data.version)
        throw new ApplicationFailure("conflict");
      const { recordQuote, ...details } = parsed.data.details;
      const next = this.applyOperation(
        state,
        { ...priced(details), source: current.source },
        id,
      );
      Object.assign(current, next, { version: current.version });
      return {
        operation: current,
        quote: recordQuote ? this.operationQuote(state, current) : null,
      };
    });
    return { ...changed.operation, quote: changed.quote };
  }
  async removeOperation(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) => {
      const current = state.operations.find((item) => item.id === id);
      if (!current) throw new ApplicationFailure("notFound");
      const next = state.operations.filter((item) => item.id !== id);
      if (!this.quantityAfter(state, next, current.accountId, current.assetId))
        throw new ApplicationFailure("conflict");
      state.operations = next;
      return { id };
    });
  }
  /** Broker note or custody file; lines are matched to assets by ticker, never by inference. */
  async importOperations(
    session: string | undefined,
    input: {
      requestId: string;
      content: string;
      accountId: string;
      apply: boolean;
      delimiter?: "," | ";" | "\t" | "|";
      hasHeader: boolean;
      dateFormat: "yyyy-mm-dd" | "dd/mm/yyyy" | "mm/dd/yyyy" | "dd-mm-yyyy";
      decimalSeparator: "," | ".";
      mapping: {
        date: number;
        ticker: number;
        type: number;
        quantity: number;
        price: number;
        costs?: number | null;
      };
    },
  ) {
    await this.investmentAccount(session, input.accountId);
    const context = await this.access.authorize(
      session,
      input.apply ? "investments:write" : "investments:read",
    );
    const read = await this.state(session);
    const rows = linesFromCsvRows(input, read.assets, read.operations);
    if (!input.apply)
      return {
        rows,
        counts: {
          new: rows.filter((r) => r.status === "new").length,
          duplicate: rows.filter((r) => r.status === "duplicate").length,
          rejected: rows.filter((r) => r.status === "rejected").length,
        },
      };
    return this.repository.change(context, (state) => {
      let imported = 0;
      for (const row of rows) {
        if (row.status !== "new") continue;
        if (state.operations.some((o) => o.externalId === row.externalId))
          continue;
        const operation = this.applyOperation(state, {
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
        });
        state.operations.push(operation);
        imported += 1;
      }
      return {
        rows,
        counts: {
          new: imported,
          duplicate: rows.filter((r) => r.status === "duplicate").length,
          rejected: rows.filter((r) => r.status === "rejected").length,
        },
      };
    });
  }

  // ---- corporate events ----
  async events(session: string | undefined, assetId?: string) {
    const state = await this.state(session);
    return state.events
      .filter((item) => !assetId || item.assetId === assetId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  async addEvent(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = eventDetailsSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    return this.repository.change(context, (state) => {
      if (!state.assets.some((asset) => asset.id === parsed.data.assetId))
        throw new ApplicationFailure("notFound");
      if (state.events.length >= 2000) throw new ApplicationFailure("capacity");
      const event: CorporateEvent = {
        ...parsed.data,
        id: this.runtime.id(),
        version: 0,
      };
      const next = [...state.events, event];
      if (!this.eventsKeepPositions(state, next, event.assetId))
        throw new ApplicationFailure("conflict");
      state.events.push(event);
      return event;
    });
  }
  async removeEvent(session: string | undefined, id: string) {
    const context = await this.access.authorize(session, "investments:write");
    return this.repository.change(context, (state) => {
      const event = state.events.find((item) => item.id === id);
      if (!event) throw new ApplicationFailure("notFound");
      const next = state.events.filter((item) => item.id !== id);
      // A later sale may depend on the units this event created.
      if (!this.eventsKeepPositions(state, next, event.assetId))
        throw new ApplicationFailure("conflict");
      state.events = next;
      return { id };
    });
  }
}

function monthEnds(today: string, months: number) {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: months }, (_, index) => {
    const offset = months - 1 - index;
    if (offset === 0) return today;
    return new Date(Date.UTC(year, month - offset, 0))
      .toISOString()
      .slice(0, 10);
  });
}
