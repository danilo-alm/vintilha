import { maxSkippedRows } from "../contracts/validation";
import { headerNames } from "../domain/csv-layout";
import type { RememberedLayout } from "../read-models/imports";
import {
  csvTable,
  detectDelimiter,
  linesFromCsv,
  parseAmount,
  parseCsv,
  parseDate,
  type CsvOptions,
  type DateFormat,
} from "../domain/parsers";

/** Same limit the server applies, checked first so a big file fails with a clear message. */
export const maxFileBytes = 4_000_000;
export const maxFileLines = 5000;

export type Delimiter = "," | ";" | "\t" | "|";
export type TargetKind = "account" | "card" | "operations";
export type LedgerField =
  | "date"
  | "description"
  | "amount"
  | "debit"
  | "credit"
  | "payee"
  | "externalId";
export type OperationField =
  "date" | "ticker" | "type" | "quantity" | "price" | "costs";
export type Field = LedgerField | OperationField;
export type AmountMode = "amount" | "debitCredit";

export interface MappingConfig {
  delimiter: Delimiter;
  hasHeader: boolean;
  /** Rows above the table that are left out. */
  skipRows: number;
  dateFormat: DateFormat;
  decimalSeparator: "," | ".";
  mode: AmountMode;
  invertSign: boolean;
  columns: Partial<Record<Field, number | null>>;
}

export const delimiters: readonly Delimiter[] = [";", ",", "\t", "|"];
export const dateFormats: readonly DateFormat[] = [
  "dd/mm/yyyy",
  "yyyy-mm-dd",
  "mm/dd/yyyy",
  "dd-mm-yyyy",
];

/** Brazilian statements are often Windows-1252: a replacement character reveals the wrong guess. */
export function decodeFile(buffer: ArrayBuffer) {
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  if (!utf8.includes("�")) return { text: utf8, encoding: "utf-8" as const };
  return {
    text: new TextDecoder("windows-1252").decode(buffer),
    encoding: "windows-1252" as const,
  };
}

export function formatOfFile(name: string): "csv" | "ofx" | null {
  if (/\.csv$/iu.test(name)) return "csv";
  if (/\.ofx$/iu.test(name)) return "ofx";
  return null;
}

const plain = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Tried in order, most specific first; a column already taken is not offered again. */
const headerPatterns: Record<Field, readonly RegExp[]> = {
  date: [/^data$/u, /^date$/u, /^dt\b/u, /\bdata\b/u, /\bdate\b/u, /pregao/u],
  externalId: [
    /identificador/u,
    /^id$/u,
    /fitid/u,
    /transaction id/u,
    /documento/u,
    /^doc\b/u,
    /\bnsu\b/u,
  ],
  description: [
    /descri/u,
    /historico/u,
    /^memo$/u,
    /lancamento/u,
    /detalhe/u,
    /titulo/u,
    /title/u,
  ],
  amount: [
    /^valor\b/u,
    /^amount$/u,
    /\bvalor\b/u,
    /amount/u,
    /\bvalue\b/u,
    /montante/u,
    /quantia/u,
  ],
  debit: [/debito/u, /debit/u, /saida/u],
  credit: [/credito/u, /credit/u, /entrada/u],
  payee: [
    /favorecido/u,
    /beneficiario/u,
    /payee/u,
    /merchant/u,
    /estabelecimento/u,
    /contraparte/u,
    /\bnome\b/u,
  ],
  ticker: [/ticker/u, /^ativo$/u, /codigo/u, /papel/u, /symbol/u, /\bativo\b/u],
  type: [
    /^tipo$/u,
    /^type$/u,
    /c\/v/u,
    /compra.*venda/u,
    /operacao/u,
    /natureza/u,
    /\bside\b/u,
  ],
  quantity: [/quantidade/u, /\bqtde?\b/u, /quantity/u, /\bqty\b/u],
  price: [/preco/u, /price/u, /cotacao/u, /unitario/u],
  costs: [
    /custo/u,
    /taxa/u,
    /corretagem/u,
    /emolumento/u,
    /\bfees?\b/u,
    /cost/u,
  ],
};

const ledgerFields: readonly LedgerField[] = [
  "date",
  "externalId",
  "description",
  "amount",
  "debit",
  "credit",
  "payee",
];
const operationFields: readonly OperationField[] = [
  "date",
  "ticker",
  "type",
  "quantity",
  "price",
  "costs",
];

function fromHeader(header: readonly string[], fields: readonly Field[]) {
  const names = header.map(plain);
  const used = new Set<number>();
  const columns: Partial<Record<Field, number | null>> = {};
  for (const field of fields) {
    for (const pattern of headerPatterns[field]) {
      const index = names.findIndex(
        (name, position) => !used.has(position) && pattern.test(name),
      );
      if (index >= 0) {
        columns[field] = index;
        used.add(index);
        break;
      }
    }
  }
  return columns;
}

const anyDate = (value: string) =>
  dateFormats.some((format) => parseDate(value, format) !== null);
export const looksLikeAmount = (value: string) =>
  value.trim() !== "" &&
  (parseAmount(value, ",") !== null || parseAmount(value, ".") !== null);

const share = (
  rows: readonly string[][],
  column: number,
  test: (value: string) => boolean,
) => {
  const values = rows.map((row) => (row[column] ?? "").trim()).filter(Boolean);
  return values.length ? values.filter(test).length / values.length : 0;
};

/** A file without a header still gets a starting point from what its cells look like. */
function fromContent(
  sample: readonly string[][],
  columns: Partial<Record<Field, number | null>>,
  fields: readonly Field[],
) {
  const width = Math.max(0, ...sample.map((row) => row.length));
  const taken = () =>
    new Set(Object.values(columns).filter((v) => typeof v === "number"));
  const first = (test: (value: string) => boolean) => {
    const used = taken();
    for (let column = 0; column < width; column++)
      if (!used.has(column) && share(sample, column, test) >= 0.6)
        return column;
    return undefined;
  };
  columns.date ??= first(anyDate);
  if (fields.includes("description")) {
    if (columns.amount == null && columns.debit == null)
      columns.amount = first(looksLikeAmount);
    if (columns.description == null) {
      const used = taken();
      let best = -1,
        length = 0;
      for (let column = 0; column < width; column++) {
        if (used.has(column)) continue;
        const total = sample.reduce(
          (sum, row) => sum + (row[column] ?? "").trim().length,
          0,
        );
        if (total > length) {
          best = column;
          length = total;
        }
      }
      if (best >= 0) columns.description = best;
    }
  }
  return columns;
}

const filled = (row: readonly string[]) =>
  row.filter((cell) => cell.trim() !== "").length;
const hasValues = (row: readonly string[]) =>
  row.some((cell) => anyDate(cell) || looksLikeAmount(cell));

/** Where the table starts. Banks often write the holder, the account and the period above it. */
function detectTable(
  rows: readonly string[][],
  fields: readonly Field[],
): { hasHeader: boolean; skipRows: number } {
  const top = rows.slice(0, maxSkippedRows + 1);
  const named = top.findIndex((row, index) => {
    if (hasValues(row)) return false;
    const { date, amount, debit, credit, quantity } = fromHeader(row, fields);
    if (date == null) return false;
    if ([amount, debit, credit, quantity].every((column) => column == null))
      return false;
    return rows
      .slice(index + 1, index + 4)
      .some((next) => anyDate(next[date] ?? ""));
  });
  if (named >= 0) return { hasHeader: true, skipRows: named };
  let first = top.findIndex(
    (row) => row.some(anyDate) && row.some(looksLikeAmount),
  );
  if (first < 0)
    return {
      hasHeader: rows.length > 1 && !hasValues(rows[0]!),
      skipRows: 0,
    };
  // A broken line right above still belongs to the table: it must be shown as rejected, not lost.
  while (
    first > 0 &&
    hasValues(rows[first - 1]!) &&
    rows[first - 1]!.length === rows[first]!.length &&
    filled(rows[first - 1]!) > 2
  )
    first--;
  const above = rows[first - 1];
  return above && !hasValues(above) && filled(above) > 1
    ? { hasHeader: true, skipRows: first - 1 }
    : { hasHeader: false, skipRows: first };
}
/**
 * Day first is the Brazilian default. A count of parsed dates alone is not enough: every 01/10 also
 * reads as month first, so one bad line would flip the whole file to the wrong dates. Month first
 * also needs its first part to vary less than the second, as months do in a statement.
 */
function detectDateFormat(values: readonly string[]): DateFormat {
  const parsed = (format: DateFormat) =>
    values.filter((value) => parseDate(value, format) !== null).length;
  const distinct = (position: number) =>
    new Set(values.map((value) => value.split(/[/.\-\s]/u)[position])).size;
  if (parsed("yyyy-mm-dd") > parsed("dd/mm/yyyy")) return "yyyy-mm-dd";
  if (parsed("mm/dd/yyyy") > parsed("dd/mm/yyyy") && distinct(0) < distinct(1))
    return "mm/dd/yyyy";
  return values[0]?.includes("-") ? "dd-mm-yyyy" : "dd/mm/yyyy";
}
function detectDecimal(
  values: readonly string[],
  delimiter: Delimiter,
): "," | "." {
  const parsed = (separator: "," | ".") =>
    values.filter((value) => parseAmount(value, separator) !== null).length;
  const comma = parsed(","),
    dot = parsed(".");
  if (comma !== dot) return comma > dot ? "," : ".";
  return delimiter === ";" ? "," : ".";
}

/**
 * Reads the file's own shape into a starting mapping. The user can overrule every choice; a change
 * of delimiter or header starts over because the columns themselves change.
 */
export function suggestConfig(
  content: string,
  kind: TargetKind,
  overrides: { delimiter?: Delimiter; headerRow?: number | null } = {},
): MappingConfig {
  const delimiter = overrides.delimiter ?? detectDelimiter(content);
  const rows = parseCsv(content, delimiter);
  const fields = kind === "operations" ? operationFields : ledgerFields;
  const { headerRow } = overrides;
  const found = detectTable(rows, fields);
  const { hasHeader, skipRows } =
    headerRow === undefined
      ? found
      : headerRow === null
        ? {
            hasHeader: false,
            skipRows: found.skipRows + (found.hasHeader ? 1 : 0),
          }
        : { hasHeader: true, skipRows: headerRow };
  const { header, data } = csvTable(rows, { hasHeader, skipRows });
  const sample = data.slice(0, 20);
  const columns = header ? fromHeader(header, fields) : {};
  fromContent(sample, columns, fields);
  const values = (column: number | null | undefined) =>
    column === null || column === undefined
      ? []
      : sample.map((row) => (row[column] ?? "").trim()).filter(Boolean);
  const mode: AmountMode =
    columns.amount == null && columns.debit != null && columns.credit != null
      ? "debitCredit"
      : "amount";
  const money =
    kind === "operations"
      ? [...values(columns.price), ...values(columns.quantity)]
      : [
          ...values(columns.amount),
          ...values(columns.debit),
          ...values(columns.credit),
        ];
  return {
    delimiter,
    hasHeader,
    skipRows,
    dateFormat: detectDateFormat(values(columns.date)),
    decimalSeparator: detectDecimal(money, delimiter),
    mode,
    invertSign: kind === "card" && mode === "amount",
    columns,
  };
}

/**
 * The person's own choices for an earlier file of the same layout, when this file has it: the same
 * column names anywhere near the top or, without a header, the same number of columns.
 */
export function rememberedConfig(
  content: string,
  kind: TargetKind,
  targetId: string,
  layouts: readonly RememberedLayout[],
): MappingConfig | null {
  for (const { target, options } of layouts) {
    if (target.type !== kind || target.id !== targetId) continue;
    const { delimiter, layout, mapping } = options;
    const rows = parseCsv(content, delimiter);
    let skipRows: number;
    if (layout.header) {
      const names = JSON.stringify(layout.header);
      skipRows = rows
        .slice(0, maxSkippedRows + 1)
        .findIndex((row) => JSON.stringify(headerNames(row)) === names);
      if (skipRows < 0) continue;
    } else {
      const guess = suggestConfig(content, kind, { delimiter });
      if (guess.hasHeader || rows[guess.skipRows]?.length !== layout.width)
        continue;
      skipRows = guess.skipRows;
    }
    const config: MappingConfig = {
      delimiter,
      hasHeader: layout.header !== null,
      skipRows,
      dateFormat: options.dateFormat,
      decimalSeparator: options.decimalSeparator,
      mode:
        kind !== "operations" && mapping.amount == null
          ? "debitCredit"
          : "amount",
      invertSign: options.invertSign ?? false,
      columns: { ...mapping },
    };
    // Choices that read nothing here are worse than a fresh guess.
    if (readingCheck(content, config, kind)?.readable) return config;
  }
  return null;
}

/** Fields that must be chosen before the file can be read. */
export function requiredFields(
  kind: TargetKind,
  mode: AmountMode,
): readonly Field[] {
  if (kind === "operations")
    return ["date", "ticker", "type", "quantity", "price"];
  return mode === "amount"
    ? ["date", "description", "amount"]
    : ["date", "description", "debit", "credit"];
}
export const mappingComplete = (config: MappingConfig, kind: TargetKind) =>
  requiredFields(kind, config.mode).every(
    (field) => typeof config.columns[field] === "number",
  );

export function toCsvOptions(config: MappingConfig): CsvOptions {
  const { columns } = config;
  const single = config.mode === "amount";
  return {
    delimiter: config.delimiter,
    hasHeader: config.hasHeader,
    skipRows: config.skipRows,
    dateFormat: config.dateFormat,
    decimalSeparator: config.decimalSeparator,
    invertSign: config.invertSign,
    mapping: {
      date: columns.date!,
      description: columns.description!,
      amount: single ? columns.amount! : null,
      debit: single ? null : columns.debit!,
      credit: single ? null : columns.credit!,
      payee: columns.payee ?? null,
      externalId: columns.externalId ?? null,
    },
  };
}
export function toOperationOptions(config: MappingConfig) {
  const { columns } = config;
  return {
    delimiter: config.delimiter,
    hasHeader: config.hasHeader,
    skipRows: config.skipRows,
    dateFormat: config.dateFormat,
    decimalSeparator: config.decimalSeparator,
    mapping: {
      date: columns.date!,
      ticker: columns.ticker!,
      type: columns.type!,
      quantity: columns.quantity!,
      price: columns.price!,
      costs: columns.costs ?? null,
    },
  };
}

/** How many data lines the current mapping can read, so a wrong choice shows before the preview. */
export function readingCheck(
  content: string,
  config: MappingConfig,
  kind: TargetKind,
) {
  if (!mappingComplete(config, kind)) return null;
  if (kind !== "operations") {
    const lines = linesFromCsv(content, toCsvOptions(config));
    return {
      total: lines.length,
      readable: lines.filter((line) => !line.reason).length,
    };
  }
  const rows = parseCsv(content, config.delimiter);
  const { data } = csvTable(rows, config);
  const { columns } = config;
  const cell = (row: string[], column: number | null | undefined) =>
    (row[column!] ?? "").trim();
  return {
    total: data.length,
    readable: data.filter(
      (row) =>
        parseDate(cell(row, columns.date), config.dateFormat) !== null &&
        parseAmount(cell(row, columns.quantity), config.decimalSeparator) !==
          null &&
        parseAmount(cell(row, columns.price), config.decimalSeparator) !==
          null &&
        cell(row, columns.ticker) !== "",
    ).length,
  };
}

/** The first date as this mapping reads it: an ambiguous 01/10 can only be checked by seeing it. */
export function dateExample(rows: readonly string[][], config: MappingConfig) {
  const column = config.columns.date;
  if (typeof column !== "number") return null;
  for (const row of csvTable(rows, config).data) {
    const raw = (row[column] ?? "").trim();
    const date = parseDate(raw, config.dateFormat);
    if (date) return { raw, date };
  }
  return null;
}

/** Exactly the rule the server applies to a corrected amount: zero and unclear text stay rejected. */
export function correctedAmount(value: string) {
  const text = value.trim();
  if (!text) return null;
  const amount = parseAmount(text, text.includes(",") ? "," : ".");
  return amount === null || /^-?0+(\.0+)?$/u.test(amount) ? null : amount;
}

export { amountFromRaw } from "../domain/parsers";
