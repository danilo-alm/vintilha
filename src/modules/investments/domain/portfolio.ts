import type Decimal from "decimal.js";
import { Money } from "@/modules/transactions/domain/ledger";

export const assetClasses = [
  /** ON, PN and their variants share a class and retain their distinct tickers. */
  "stock",
  "unit",
  "fii",
  "etf",
  "bdr",
  "fund",
  /** Quantity and valuation of their own; quotes stay manual until a source is chosen (RF-14). */
  "crypto",
  "other",
] as const;
export type AssetClass = (typeof assetClasses)[number];
/**
 * Earlier records split shares into ON and PN. Nothing computed differs between them, so they
 * read as one class and keep their distinct tickers.
 */
export function normalizeAssetClass(value: string): AssetClass {
  if (value === "stock-on" || value === "stock-pn") return "stock";
  return (assetClasses as readonly string[]).includes(value)
    ? (value as AssetClass)
    : "other";
}
/** Search-result kinds include listing information; the registration form keeps it separate. */
export const assetKinds = [
  "stock",
  "unit",
  "fii",
  "etf",
  "bdr",
  "fund-listed",
  "fund-unlisted",
  "crypto",
  "other-listed",
  "other",
] as const;
export type AssetKind = (typeof assetKinds)[number];
export function assetKindOf(
  asset: Pick<AssetDetails, "assetClass" | "listed">,
): AssetKind {
  if (asset.assetClass === "fund")
    return asset.listed ? "fund-listed" : "fund-unlisted";
  if (asset.assetClass === "other" && asset.listed) return "other-listed";
  return asset.assetClass;
}
export function assetDetailsOfKind(kind: AssetKind) {
  switch (kind) {
    case "fund-listed":
      return { assetClass: "fund" as const, listed: true };
    case "fund-unlisted":
      return { assetClass: "fund" as const, listed: false };
    case "other-listed":
      return { assetClass: "other" as const, listed: true };
    case "crypto":
    case "other":
      return { assetClass: kind, listed: false };
    default:
      return { assetClass: kind, listed: true };
  }
}
export interface AssetDetails {
  name: string;
  /** Ticker is a code, not the asset identity: it can change without losing history. */
  ticker: string | null;
  assetClass: AssetClass;
  /** Listed FII and unlisted fund are different things: this records which one it is. */
  listed: boolean;
  currency: "BRL";
}
export interface Asset extends AssetDetails {
  connectionReference?: string;
  connectionOperations?: { externalId: string; operationId: string }[];
  id: string;
  version: number;
  archived: boolean;
}
export const causes = [
  "initial",
  "buy",
  "sell",
  "transfer",
  "event",
  "correction",
  "unspecified",
] as const;
export type Cause = (typeof causes)[number];
export interface DeclarationDetails {
  accountId: string;
  assetId: string;
  /** The day the quantity is true, never the day it was registered. */
  effectiveDate: string;
  quantity: string;
  /** Total known cost of this position, or null when unknown (zero is a different statement). */
  costTotal: string | null;
  cause: Cause;
  note: string;
}
export interface DeclarationRevision extends DeclarationDetails {
  version: number;
  registeredAt: string;
}
export interface Declaration extends DeclarationDetails {
  externalId?: string;
  id: string;
  version: number;
  assetId: string;
  registeredAt: string;
  history: DeclarationRevision[];
}
export const quoteNatures = ["close", "delayed", "nav", "manual"] as const;
export type QuoteNature = (typeof quoteNatures)[number];
/**
 * Natures a person can state for a quote they type. "delayed" describes a market price recorded
 * from the provider, so only the market recording assigns it.
 */
export const manualQuoteNatures = ["manual", "close", "nav"] as const;
export interface QuoteDetails {
  assetId: string;
  date: string;
  price: string;
  nature: QuoteNature;
  /** Free text the person typed, or a reserved id: see `quoteSources`. */
  source: string;
}
/** Sources the application writes itself; the screens name them instead of showing the id. */
export const quoteSources = {
  /** The unit price of an operation the person typed or derived from the traded total. */
  operation: "operation",
  /** The value a connected institution reports for the position. */
  connection: "connection",
} as const;
export interface Quote extends QuoteDetails {
  id: string;
  version: number;
}
export const incomeKinds = [
  "dividend",
  "jcp",
  "yield",
  "amortization",
] as const;
export interface IncomeDetails {
  assetId: string;
  kind: (typeof incomeKinds)[number];
  status: "expected" | "received";
  /** Payment date, or the expected one. */
  date: string;
  rightsDate: string | null;
  entryMode: "per-unit" | "total";
  /** The number the user typed is the reference; the other one is derived from it. */
  unitValue: string | null;
  total: string | null;
  gross: boolean;
  /** Quantity that earned the event. Never the current or the payment-day quantity by default. */
  eligibleQuantity: string | null;
  quantityBasis: "declared" | "estimated" | null;
  accountId: string | null;
  note: string;
}
export interface Income extends IncomeDetails {
  id: string;
  version: number;
  /** Credit already in the ledger that realized this event: linked, never counted again. */
  ledgerEntryId: string | null;
}

export const qty = (value: string | Decimal) => new Money(value);

/** The declaration in force for an account and asset on a date, from declared history only. */
export function declarationAt(
  declarations: Declaration[],
  accountId: string,
  assetId: string,
  date: string,
) {
  return declarations
    .filter(
      (d) =>
        d.accountId === accountId &&
        d.assetId === assetId &&
        d.effectiveDate <= date,
    )
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
}
export function latestQuote(quotes: Quote[], assetId: string, date: string) {
  return quotes
    .filter((q) => q.assetId === assetId && q.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}
/** Difference to the previous declaration of the same position; null for the first one. */
export function differences(declarations: Declaration[]) {
  const byKey = new Map<string, Declaration[]>();
  for (const d of declarations) {
    const key = `${d.accountId}|${d.assetId}`;
    byKey.set(key, [...(byKey.get(key) ?? []), d]);
  }
  const result = new Map<string, string | null>();
  for (const list of byKey.values()) {
    const sorted = [...list].sort((a, b) =>
      a.effectiveDate.localeCompare(b.effectiveDate),
    );
    sorted.forEach((d, index) =>
      result.set(
        d.id,
        index === 0
          ? null
          : qty(d.quantity)
              .minus(sorted[index - 1]!.quantity)
              .toString(),
      ),
    );
  }
  return result;
}
export interface Holding {
  assetId: string;
  quantity: string;
  accounts: { accountId: string; quantity: string; effectiveDate: string }[];
  price: { value: string; date: string; nature: string } | null;
  /** quantity × price. Null without a price: a missing quote is never zero. */
  value: string | null;
  /** Sum of known costs; null unless every open position states its cost. */
  knownCost: string | null;
  /** Known cost ÷ quantity, to the cent. */
  averagePrice: string | null;
  unrealized: string | null;
  firstReference: { date: string; price: string | null } | null;
  /** Price change since tracking began, which is not a return and not a gain on cost. */
  priceChange: string | null;
  priceStale: boolean;
}
/**
 * How a new income of an asset starts: like its latest one, otherwise what its class usually pays.
 */
export function incomeDefaults(
  asset: Pick<Asset, "assetClass">,
  incomes: readonly Pick<Income, "date" | "kind" | "gross" | "accountId">[],
): Pick<Income, "kind" | "gross" | "accountId"> {
  const [latest] = [...incomes].sort((a, b) => b.date.localeCompare(a.date));
  return latest
    ? { kind: latest.kind, gross: latest.gross, accountId: latest.accountId }
    : {
        kind: asset.assetClass === "fii" ? "yield" : "dividend",
        gross: true,
        accountId: null,
      };
}
export function holdings(
  assets: Asset[],
  declarations: Declaration[],
  quotes: Quote[],
  date: string,
): Holding[] {
  return assets.flatMap((asset) => {
    const mine = declarations.filter((d) => d.assetId === asset.id);
    const keys = [...new Set(mine.map((d) => d.accountId))];
    const open = keys
      .map((accountId) => declarationAt(mine, accountId, asset.id, date))
      .filter((d): d is Declaration => !!d && qty(d.quantity).gt(0));
    if (open.length === 0) return [];
    const quantity = open.reduce((s, d) => s.plus(d.quantity), new Money(0));
    const quote = latestQuote(quotes, asset.id, date);
    const value = quote ? quantity.times(quote.price) : null;
    const costKnown = open.every((d) => d.costTotal !== null);
    const knownCost = costKnown
      ? open.reduce((s, d) => s.plus(d.costTotal!), new Money(0))
      : null;
    const first = [...mine].sort((a, b) =>
      a.effectiveDate.localeCompare(b.effectiveDate),
    )[0]!;
    const base = latestQuote(quotes, asset.id, first.effectiveDate);
    return [
      {
        assetId: asset.id,
        quantity: quantity.toString(),
        accounts: open.map((d) => ({
          accountId: d.accountId,
          quantity: d.quantity,
          effectiveDate: d.effectiveDate,
        })),
        price: quote
          ? { value: quote.price, date: quote.date, nature: quote.nature }
          : null,
        value: value ? value.toFixed(2) : null,
        knownCost: knownCost ? knownCost.toFixed(2) : null,
        averagePrice: knownCost ? knownCost.div(quantity).toFixed(2) : null,
        unrealized:
          value && knownCost ? value.minus(knownCost).toFixed(2) : null,
        firstReference: {
          date: first.effectiveDate,
          price: base?.price ?? null,
        },
        priceChange:
          quote && base && quote.id !== base.id
            ? new Money(quote.price).minus(base.price).toString()
            : null,
        // A quote older than a week is flagged, but still used and still dated.
        priceStale: !!quote && daysApart(quote.date, date) > 7,
      },
    ];
  });
}
function daysApart(from: string, to: string) {
  return Math.round(
    (new Date(`${to}T00:00:00Z`).getTime() -
      new Date(`${from}T00:00:00Z`).getTime()) /
      86_400_000,
  );
}

export interface IncomeView {
  unitValue: string | null;
  total: string | null;
  /** Total derived from a unit amount needs more places than a currency shows. */
  totalExact: string | null;
  /** True when both numbers were typed but do not match after cent rounding. */
  needsReview: boolean;
  basis: string | null;
}
/**
 * The typed number is the reference. total = unit × eligible quantity, unit = total ÷ quantity.
 * Without a quantity the other figure stays unavailable; zero never divides.
 */
export function incomeView(income: IncomeDetails): IncomeView {
  const q = income.eligibleQuantity ? qty(income.eligibleQuantity) : null;
  const usable = q && q.gt(0) ? q : null;
  let unit = income.unitValue;
  let total = income.total;
  let exact: string | null = null;
  let review = false;
  if (income.entryMode === "per-unit" && income.unitValue !== null) {
    if (usable) {
      exact = usable.times(income.unitValue).toString();
      total = qty(exact).toDecimalPlaces(2, Money.ROUND_HALF_EVEN).toFixed(2);
    } else total = null;
  } else if (income.entryMode === "total" && income.total !== null) {
    if (usable)
      unit = new Money(income.total).div(usable).toDecimalPlaces(8).toString();
    else unit = null;
  }
  if (income.unitValue !== null && income.total !== null && usable) {
    const derived = usable
      .times(income.unitValue)
      .toDecimalPlaces(2, Money.ROUND_HALF_EVEN);
    review = !derived.eq(income.total);
  }
  return {
    unitValue: unit,
    total,
    totalExact: exact,
    needsReview: review,
    basis: usable ? usable.toString() : null,
  };
}

export const netWorthKinds = {
  asset: ["property", "vehicle", "other-asset"],
  liability: ["loan", "financing", "card-debt", "other-debt"],
} as const;
export interface NetWorthItemDetails {
  side: "asset" | "liability";
  kind: string;
  name: string;
  /** Current value (assets) or outstanding balance (debts), always positive. */
  value: string;
  valueDate: string;
  /** Original principal of a debt, when known. No installments are ever invented. */
  principal: string | null;
  note: string;
  /** Terms of a debt as informed or estimated by the user; absent installments are not invented. */
  debt?: {
    installmentAmount: string;
    installmentsRemaining: number;
    nextDue: string;
    /** Yearly charges, as a percentage. */
    annualRate: string | null;
    nature: "informed" | "estimated";
  } | null;
}
export interface NetWorthItem extends NetWorthItemDetails {
  id: string;
  version: number;
  archived: boolean;
  history: { date: string; value: string; recordedAt: string }[];
}
export interface NetWorthInput {
  accounts: {
    id: string;
    name: string;
    type: string;
    /** Presentation currency: a foreign account without a rate arrives here as null. */
    balance: string | null;
  }[];
  holdings: Holding[];
  /** Accounts that hold detailed positions: their balance must not be added again. */
  accountsWithPositions: Set<string>;
  items: NetWorthItem[];
  cardDebt: string;
}
export interface NetWorth {
  cash: string;
  investments: string;
  otherAssets: string;
  liabilities: string;
  total: string;
  limitations: ("noReference" | "noQuote")[];
  overlaps: string[];
}
/** Signed account balances by group; manual items and card debt; no value counted twice. */
/** A zero total built only from gaps is an unknown month, not a net worth of zero. */
export const isUnknownNetWorth = (point: {
  total: string;
  limitations: readonly unknown[];
}) => point.limitations.length > 0 && /^-?0+(\.0+)?$/.test(point.total);
export function netWorth(input: NetWorthInput): NetWorth {
  const limitations = new Set<"noReference" | "noQuote">();
  const overlaps: string[] = [];
  let cash = new Money(0);
  let investments = new Money(0);
  let liabilities = new Money(0);
  for (const account of input.accounts) {
    if (
      account.type === "investment" &&
      input.accountsWithPositions.has(account.id)
    ) {
      // The detailed positions are the value; the account balance would count it twice.
      if (account.balance !== null) overlaps.push(account.id);
      continue;
    }
    if (account.balance === null) {
      limitations.add("noReference");
      continue;
    }
    if (account.type === "investment")
      investments = investments.plus(account.balance);
    else if (account.type === "liability")
      liabilities = liabilities.plus(new Money(account.balance).abs());
    else cash = cash.plus(account.balance);
  }
  for (const holding of input.holdings) {
    if (holding.value === null) limitations.add("noQuote");
    else investments = investments.plus(holding.value);
  }
  let otherAssets = new Money(0);
  for (const item of input.items) {
    if (item.archived) continue;
    if (item.side === "asset") otherAssets = otherAssets.plus(item.value);
    else liabilities = liabilities.plus(item.value);
  }
  liabilities = liabilities.plus(input.cardDebt);
  return {
    cash: cash.toFixed(2),
    investments: investments.toFixed(2),
    otherAssets: otherAssets.toFixed(2),
    liabilities: liabilities.toFixed(2),
    total: cash
      .plus(investments)
      .plus(otherAssets)
      .minus(liabilities)
      .toFixed(2),
    limitations: [...limitations],
    overlaps,
  };
}
