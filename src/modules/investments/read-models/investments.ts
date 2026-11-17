import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { AccountType } from "@/modules/accounts/domain/account";
import type { Invoice } from "@/modules/cards/domain/card";
import { Money } from "@/modules/transactions/domain/ledger";
import {
  debtSchedule,
  operationTotal,
  performance,
  positionsAt,
  twr,
  valuationPoints,
} from "../domain/performance";
import {
  differences,
  holdings,
  incomeView,
  netWorth,
  type Asset,
  type NetWorthItem,
} from "../domain/portfolio";
import type { InvestmentsState } from "../domain/state";

/** The last day of each of the past months, ending today. */
export function monthEnds(today: string, months: number) {
  const [year, month] = today.split("-").map(Number) as [number, number];
  return Array.from({ length: months }, (_, index) => {
    const offset = months - 1 - index;
    if (offset === 0) return today;
    return new Date(Date.UTC(year, month - offset, 0))
      .toISOString()
      .slice(0, 10);
  });
}

export function operationsView(state: InvestmentsState, assetId?: string) {
  return state.operations
    .filter((item) => !assetId || item.assetId === assetId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((item) => ({ ...item, total: operationTotal(item) }));
}

export function eventsView(state: InvestmentsState, assetId?: string) {
  return state.events
    .filter((item) => !assetId || item.assetId === assetId)
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** The portfolio screen receives only the records and totals it renders. */
export function investmentsHome(
  view: ReturnType<typeof portfolioView>,
  series: ReturnType<typeof portfolioSeries>,
) {
  return {
    view: {
      date: view.date,
      assets: view.assets.map(({ id, name, ticker, assetClass, archived }) => ({
        id,
        name,
        ticker,
        assetClass,
        archived,
      })),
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
export function netWorthPage(
  view: ReturnType<typeof netWorthView>,
  series: ReturnType<typeof netWorthSeriesView>,
) {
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

/** Positions, values and performance of the portfolio on a date; nothing is valued at zero. */
export function portfolioView(state: InvestmentsState, date: string) {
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
        ? known.reduce((s, h) => s.plus(h.unrealized!), new Money(0)).toFixed(2)
        : null,
    incomeReceived: receivedIncome(state, date.slice(0, 4)),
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
    allocation: allocation(active, known),
  };
}

/** Share of what has a known value; assets without a price stay out and are reported apart. */
export function allocation(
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
export function portfolioSeries(
  state: InvestmentsState,
  today: string,
  months = 12,
) {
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
        ? known.reduce((sum, h) => sum.plus(h.value!), new Money(0)).toFixed(2)
        : null,
      partial: known.length !== list.length,
    };
  });
}

/** Net worth at each month end. A figure unknown on that date stays out and is flagged. */
export function netWorthSeriesView(sources: {
  state: InvestmentsState;
  accounts: readonly {
    id: string;
    nickname: string;
    type: AccountType;
    archived: boolean;
  }[];
  cards: readonly { invoices: readonly Invoice[] }[];
  dates: readonly string[];
  balancesByDate: ReadonlyMap<
    string,
    readonly { accountId: string; presentation: string | null }[]
  >;
}) {
  const { state, cards, dates, balancesByDate } = sources;
  const accounts = sources.accounts.filter((a) => !a.archived);
  const active = state.assets.filter((a) => !a.archived);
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

/** Income received in a year, from the events with a known total. */
export function receivedIncome(state: InvestmentsState, year: string) {
  return state.incomes
    .filter((i) => i.status === "received" && i.date.startsWith(year))
    .reduce((sum, i) => {
      const view = incomeView(i);
      return view.total ? sum.plus(view.total) : sum;
    }, new Money(0))
    .toFixed(2);
}

/** One asset with its declarations, quotes and income, newest first. */
export function assetView(state: InvestmentsState, id: string) {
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
              .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0]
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

/** Net worth today: accounts, investments, other assets, liabilities and card debt. */
export function netWorthView(sources: {
  state: InvestmentsState;
  accounts: readonly {
    id: string;
    nickname: string;
    type: AccountType;
    archived: boolean;
  }[];
  summaries: readonly { accountId: string; presentation: string | null }[];
  cards: readonly { invoices: readonly Invoice[] }[];
  date: string;
}) {
  const { state, summaries, cards, date } = sources;
  const accounts = sources.accounts.filter((a) => !a.archived);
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

/** What the remaining installments of a debt add up to, as informed (no interest is inferred). */
export function installmentsSum(terms: {
  installmentAmount: string;
  installmentsRemaining: number;
}) {
  return new Money(terms.installmentAmount)
    .times(terms.installmentsRemaining)
    .toFixed(2);
}

/** A market figure as a storable unit price: six places at most, never zero. */
export function marketReferencePrice(
  raw: unknown,
  valid: (value: string) => boolean,
): string | null {
  if (typeof raw !== "string") return null;
  try {
    const value = new Money(raw)
      .toDecimalPlaces(6, Money.ROUND_HALF_EVEN)
      .toFixed();
    return valid(value) ? value : null;
  } catch {
    return null;
  }
}

/** Month ends of the net worth series shown on its screen. */
export const netWorthDates = (today: string) => monthEnds(today, 12);

/** The investments home: today's portfolio and its monthly series. */
export function investmentsHomePage(state: InvestmentsState, today: string) {
  return investmentsHome(
    portfolioView(state, today),
    portfolioSeries(state, today),
  );
}

/**
 * The net worth screen. Archived accounts stay out of both the figure of today and the series;
 * `balancesByDate` holds the calculated balances on `netWorthDates(today)`.
 */
export function netWorthScreen(sources: {
  state: InvestmentsState;
  accounts: Parameters<typeof netWorthView>[0]["accounts"];
  summaries: Parameters<typeof netWorthView>[0]["summaries"];
  cards: Parameters<typeof netWorthView>[0]["cards"];
  balancesByDate: Parameters<typeof netWorthSeriesView>[0]["balancesByDate"];
  today: string;
}) {
  const { state, summaries, cards, balancesByDate, today } = sources;
  const accounts = sources.accounts.filter((account) => !account.archived);
  return netWorthPage(
    netWorthView({ state, accounts, summaries, cards, date: today }),
    netWorthSeriesView({
      state,
      accounts,
      cards,
      dates: netWorthDates(today),
      balancesByDate,
    }),
  );
}
