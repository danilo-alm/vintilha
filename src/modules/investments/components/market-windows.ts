import {
  addDays,
  addMonths,
  formatIsoDate,
  parseIsoDate,
} from "@/lib/calendar-date";
import { quoteSources, type Quote } from "../domain/portfolio";

/**
 * Chart windows over the provider's daily series. The configured plan returns one close per
 * session (`1d`) and up to three months, so there is no intraday window: a daily series is never
 * presented as a day's movement, and no point is interpolated.
 */
export const marketRanges = ["5d", "1m", "3m"] as const;
export type MarketRange = (typeof marketRanges)[number];

interface DailyPoint {
  /** Session date, YYYY-MM-DD. */
  date: string;
}

/** The calendar day `months` before `date`, clamped to the shorter month (31/03 → 28/02). */
export function monthsBefore(date: string, months: number) {
  return formatIsoDate(addMonths(parseIsoDate(date)!, -months));
}

/**
 * Slices of an ascending daily series, counted back from its latest session rather than from
 * today: sessions within the last five calendar days, one month and three months.
 * A window is offered only when it shows real points the narrower ones do not, and only with at
 * least two points; fewer than two points in the whole series offer no window at all.
 */
export function marketWindows<Point extends DailyPoint>(
  prices: readonly Point[],
): { range: MarketRange; points: Point[] }[] {
  if (prices.length < 2) return [];
  const latest = prices.at(-1)!.date;
  const latestDate = parseIsoDate(latest);
  if (!latestDate) return [];
  const cutoffs: Record<MarketRange, string> = {
    "5d": formatIsoDate(addDays(latestDate, -5)),
    "1m": monthsBefore(latest, 1),
    "3m": monthsBefore(latest, 3),
  };
  const windows: { range: MarketRange; points: Point[] }[] = [];
  for (const range of marketRanges) {
    const points = prices.filter((p) => p.date > cutoffs[range]);
    const previous = windows.at(-1);
    // Windows are nested suffixes of the series: a longer one is a different one.
    if (points.length >= 2 && points.length > (previous?.points.length ?? 0))
      windows.push({ range, points });
  }
  return windows;
}

/** Recognize already stored market provenance even if the provider is turned off or changes. */
export function isMarketQuoteSource(source: string, marketSource?: string) {
  return (
    source === "brapi" ||
    (!!marketSource && marketSource !== "none" && source === marketSource)
  );
}

/**
 * The quote's source in words when the application wrote it: a reserved id is never shown raw.
 * `marketSource` is the market reader's id; a delayed quote always came from the market.
 */
export function reservedQuoteSource(
  quote: Pick<Quote, "source" | "nature">,
  marketSource?: string,
): "market" | "operation" | "connection" | null {
  if (quote.source === quoteSources.operation) return "operation";
  if (quote.source === quoteSources.connection) return "connection";
  if (
    quote.nature === "delayed" ||
    isMarketQuoteSource(quote.source, marketSource)
  )
    return "market";
  return null;
}

/**
 * How a stored quote source reads on screen. Reserved ids the application writes itself are
 * named; anything else is what the person typed. The stored provenance never changes.
 */
export function quoteSourceLabel(
  source: string,
  marketSource: string,
  names: { market: string; operation: string; connection: string },
) {
  if (isMarketQuoteSource(source, marketSource)) return names.market;
  if (source === quoteSources.operation) return names.operation;
  if (source === quoteSources.connection) return names.connection;
  return source;
}
