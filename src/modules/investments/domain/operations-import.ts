import { Money } from "@/modules/transactions/domain/ledger";
import {
  detectDelimiter,
  parseAmount,
  parseCsv,
  parseDecimal,
  parseDate,
  type DateFormat,
} from "@/modules/imports/domain/parsers";
import type { Asset } from "./portfolio";
import type { Operation } from "./performance";

export interface OperationRow {
  line: number;
  externalId: string;
  ticker: string;
  assetId: string | null;
  type: "buy" | "sell" | null;
  date: string | null;
  quantity: string | null;
  price: string | null;
  costs: string | null;
  status: "new" | "duplicate" | "rejected";
  reason: string | null;
}
/** Maps a broker's CSV to operations. A ticker that matches no asset is rejected, never created. */
export function linesFromCsvRows(
  input: {
    content: string;
    accountId: string;
    delimiter?: "," | ";" | "\t" | "|";
    hasHeader: boolean;
    dateFormat: DateFormat;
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
  assets: readonly Asset[],
  existing: readonly Operation[],
): OperationRow[] {
  const rows = parseCsv(
    input.content,
    input.delimiter ?? detectDelimiter(input.content),
  );
  const data = input.hasHeader ? rows.slice(1) : rows;
  const offset = input.hasHeader ? 2 : 1;
  const known = new Set(existing.map((op) => op.externalId).filter(Boolean));
  const seen = new Map<string, number>();
  if (data.length > 5000) throw new Error("Too many lines");
  return data.map((raw, index) => {
    const cell = (column: number) => (raw[column] ?? "").trim();
    const ticker = cell(input.mapping.ticker).toUpperCase();
    const asset = assets.find((item) => item.ticker?.toUpperCase() === ticker);
    const typeText = cell(input.mapping.type).toLowerCase();
    const type = /^(c|compra|buy)/u.test(typeText)
      ? ("buy" as const)
      : /^(v|venda|sell)/u.test(typeText)
        ? ("sell" as const)
        : null;
    const date = parseDate(cell(input.mapping.date), input.dateFormat);
    // Same precision the operation form accepts: 8 places of quantity, 6 of price.
    const quantity = parseDecimal(
      cell(input.mapping.quantity),
      input.decimalSeparator,
      8,
    );
    const price = parseDecimal(
      cell(input.mapping.price),
      input.decimalSeparator,
      6,
    );
    const costs =
      input.mapping.costs === null || input.mapping.costs === undefined
        ? "0.00"
        : (parseAmount(cell(input.mapping.costs), input.decimalSeparator) ??
          null);
    const base = `op:${input.accountId}:${date}:${ticker}:${type}:${quantity}:${price}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const externalId = `${base}:${count}`;
    const reason = !asset
      ? "unknownTicker"
      : !type
        ? "invalidType"
        : !date
          ? "invalidDate"
          : quantity === null || new Money(quantity).lte(0)
            ? "invalidQuantity"
            : price === null || new Money(price).lt(0)
              ? "invalidPrice"
              : costs === null
                ? "invalidCosts"
                : null;
    return {
      line: index + offset,
      externalId,
      ticker,
      assetId: asset?.id ?? null,
      type,
      date,
      quantity,
      price,
      costs,
      status: reason ? "rejected" : known.has(externalId) ? "duplicate" : "new",
      reason,
    };
  });
}
