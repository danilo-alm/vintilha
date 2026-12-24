import { Money, normalized } from "@/modules/transactions/domain/ledger";

export type DateFormat =
  "yyyy-mm-dd" | "dd/mm/yyyy" | "mm/dd/yyyy" | "dd-mm-yyyy";
export interface CsvOptions {
  delimiter?: "," | ";" | "\t" | "|";
  hasHeader: boolean;
  /** Rows above the table, such as the holder's name and the period, left out of the reading. */
  skipRows?: number;
  dateFormat: DateFormat;
  decimalSeparator: "," | ".";
  /** Column indexes. Amount comes from one signed column or from debit and credit columns. */
  mapping: {
    date: number;
    description: number;
    amount?: number | null;
    debit?: number | null;
    credit?: number | null;
    payee?: number | null;
    externalId?: number | null;
  };
  /** Card statements usually list purchases as positive values. */
  invertSign?: boolean;
}
export interface ParsedLine {
  line: number;
  raw: string[];
  date: string | null;
  amount: string | null;
  description: string;
  payee: string;
  externalId: string | null;
  /** Machine-readable cause, translated by the interface. */
  reason: string | null;
}

export function detectDelimiter(content: string): "," | ";" | "\t" | "|" {
  const sample = content.split(/\r?\n/u).slice(0, 30).join("\n");
  const score = (delimiter: string) => {
    let quoted = false,
      total = 0;
    for (const ch of sample) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === delimiter) total += 1;
    }
    return total;
  };
  const candidates = [";", ",", "\t", "|"] as const;
  return [...candidates].sort((a, b) => score(b) - score(a))[0]!;
}
/** RFC 4180 reader: quotes, escaped quotes and line breaks inside quoted cells. */
export function parseCsv(content: string, delimiter: string): string[][] {
  const text = content.replace(/^﻿/u, "");
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  const flush = () => {
    row.push(cell);
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) flush();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      flush();
      if (row.some((value) => value.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  flush();
  if (row.some((value) => value.trim() !== "")) rows.push(row);
  return rows;
}
/** The table inside the file: its header, its data rows and the file line of the first of them. */
export function csvTable(
  rows: readonly string[][],
  shape: Pick<CsvOptions, "hasHeader" | "skipRows">,
) {
  const start = shape.skipRows ?? 0;
  const first = shape.hasHeader ? start + 1 : start;
  return {
    header: shape.hasHeader ? rows[start] : undefined,
    data: rows.slice(first),
    offset: first + 1,
  };
}
const validDay = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value &&
    value >= "1900-01-01"
  );
};
export function parseDate(value: string, format: DateFormat): string | null {
  const text = value.trim();
  const parts = text.split(/[/.\-\s]/u).filter(Boolean);
  if (parts.length < 3) return null;
  const [a, b, c] = parts as [string, string, string];
  const pad = (v: string) => v.padStart(2, "0");
  const year = (v: string) => (v.length === 2 ? `20${v}` : v);
  const iso =
    format === "yyyy-mm-dd"
      ? `${a}-${pad(b)}-${pad(c)}`
      : format === "mm/dd/yyyy"
        ? `${year(c)}-${pad(a)}-${pad(b)}`
        : `${year(c)}-${pad(b)}-${pad(a)}`;
  return validDay(iso) ? iso : null;
}
/** Exact decimal parsing; a value that is not clearly a number is rejected, never guessed. */
export function parseAmount(
  value: string,
  separator: "," | ".",
): string | null {
  let text = value.trim().replace(/\s|R\$|US\$|€| /gu, "");
  if (!text) return null;
  let negative = false;
  if (/^\(.*\)$/u.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (/[dD]$/u.test(text)) {
    negative = true;
    text = text.slice(0, -1);
  } else if (/[cC]$/u.test(text)) text = text.slice(0, -1);
  if (text.startsWith("-")) {
    negative = !negative;
    text = text.slice(1);
  } else if (text.endsWith("-")) {
    negative = !negative;
    text = text.slice(0, -1);
  } else if (text.startsWith("+")) text = text.slice(1);
  const group = separator === "," ? "." : ",";
  const pattern =
    separator === ","
      ? /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/u
      : /^(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/u;
  if (!pattern.test(text)) return null;
  const plain = text.split(group).join("").replace(separator, ".");
  const amount = new Money(plain);
  if (amount.abs().gte("1e12")) return null;
  return (negative ? amount.negated() : amount).toFixed(2);
}
/**
 * Positive quantity or price with its own number of decimal places, as written in the file. Separate
 * from `parseAmount`, whose two places would reject a fractional quantity or a share price in 1/10000.
 */
export function parseDecimal(
  value: string,
  separator: "," | ".",
  places: number,
): string | null {
  const text = value.trim().replace(/\s|R\$|US\$|€|\u00a0/gu, "");
  const group = separator === "," ? "\\." : ",";
  const decimal = separator === "," ? "," : "\\.";
  const pattern = new RegExp(
    `^(\\d{1,3}(${group}\\d{3})+|\\d+)(${decimal}\\d{1,${places}})?$`,
    "u",
  );
  if (!pattern.test(text)) return null;
  return text
    .split(separator === "," ? "." : ",")
    .join("")
    .replace(separator, ".");
}
export function linesFromCsv(
  content: string,
  options: CsvOptions,
): ParsedLine[] {
  const delimiter = options.delimiter ?? detectDelimiter(content);
  const rows = parseCsv(content, delimiter);
  const { data, offset } = csvTable(rows, options);
  const { mapping } = options;
  return data.map((raw, index) => {
    const cell = (column?: number | null) =>
      column === null || column === undefined ? "" : (raw[column] ?? "").trim();
    const date = parseDate(cell(mapping.date), options.dateFormat);
    let amount: string | null = null;
    if (mapping.amount !== null && mapping.amount !== undefined)
      amount = parseAmount(cell(mapping.amount), options.decimalSeparator);
    else {
      const debit = parseAmount(cell(mapping.debit), options.decimalSeparator);
      const credit = parseAmount(
        cell(mapping.credit),
        options.decimalSeparator,
      );
      if (debit !== null && !new Money(debit).isZero())
        amount = new Money(debit).abs().negated().toFixed(2);
      else if (credit !== null) amount = new Money(credit).abs().toFixed(2);
    }
    if (amount !== null && options.invertSign)
      amount = new Money(amount).negated().toFixed(2);
    const description = cell(mapping.description).slice(0, 160);
    const reason = !date
      ? "invalidDate"
      : amount === null
        ? "invalidAmount"
        : new Money(amount).isZero()
          ? "zeroAmount"
          : !description
            ? "missingDescription"
            : null;
    return {
      line: index + offset,
      raw,
      date,
      amount,
      description,
      payee: cell(mapping.payee).slice(0, 120),
      externalId: cell(mapping.externalId).slice(0, 120) || null,
      reason,
    };
  });
}

// ---- OFX (SGML 1.x without closing tags and XML 2.x) ----
const tag = (block: string, name: string) => {
  const match = new RegExp(`<${name}>([^<\\r\\n]*)`, "iu").exec(block);
  return match ? match[1]!.trim() : "";
};
const ofxDate = (value: string) => {
  const match = /^(\d{4})(\d{2})(\d{2})/u.exec(value.trim());
  if (!match) return null;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  return validDay(iso) ? iso : null;
};
export interface OfxStatement {
  currency: string | null;
  account: string | null;
  balance: { amount: string; date: string } | null;
  lines: ParsedLine[];
}
const entities = (value: string) =>
  value
    .replace(/&amp;/giu, "&")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&apos;/giu, "'");
export function parseOfx(content: string): OfxStatement {
  const blocks = [
    ...content.matchAll(
      /<STMTTRN>([\s\S]*?)(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/giu,
    ),
  ];
  const lines = blocks.map((match, index): ParsedLine => {
    const block = match[1]!;
    const date = ofxDate(tag(block, "DTPOSTED"));
    const rawAmount = tag(block, "TRNAMT");
    const amount = parseAmount(
      rawAmount,
      rawAmount.includes(",") && !rawAmount.includes(".") ? "," : ".",
    );
    const memo = entities(tag(block, "MEMO"));
    const name = entities(tag(block, "NAME"));
    const description = (memo || name).slice(0, 160);
    const reason = !date
      ? "invalidDate"
      : amount === null
        ? "invalidAmount"
        : new Money(amount).isZero()
          ? "zeroAmount"
          : !description
            ? "missingDescription"
            : null;
    return {
      line: index + 1,
      raw: [tag(block, "DTPOSTED"), rawAmount, memo || name],
      date,
      amount,
      description,
      payee: memo && name && memo !== name ? name.slice(0, 120) : "",
      externalId: tag(block, "FITID").slice(0, 120) || null,
      reason,
    };
  });
  const ledger = /<LEDGERBAL>([\s\S]*?)(?=<\/LEDGERBAL>|<AVAILBAL>|$)/iu.exec(
    content,
  );
  const balanceAmount = ledger ? tag(ledger[1]!, "BALAMT") : "";
  const balanceDate = ledger ? ofxDate(tag(ledger[1]!, "DTASOF")) : null;
  const parsedBalance = balanceAmount
    ? parseAmount(
        balanceAmount,
        balanceAmount.includes(",") && !balanceAmount.includes(".") ? "," : ".",
      )
    : null;
  return {
    currency: tag(content, "CURDEF") || null,
    account: tag(content, "ACCTID") || null,
    balance:
      parsedBalance && balanceDate
        ? { amount: parsedBalance, date: balanceDate }
        : null,
    lines,
  };
}

// ---- recognition ----
/**
 * Identity of a line. The source's own id wins. Without one, two identical lines of one file stay
 * distinct through their position among equals, so a real repeated charge is not lost and importing
 * the same file again recognizes both.
 */
export function fingerprints(
  lines: readonly ParsedLine[],
  scope: string,
): (string | null)[] {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    if (line.reason) return null;
    if (line.externalId) return `id:${scope}:${line.externalId}`;
    const base = `line:${scope}:${line.date}:${line.amount}:${normalized(line.description)}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return `${base}:${count}`;
  });
}
/** Reads "03/10", "PARC 3/10" or "PARCELA 3 DE 10" in a card statement description. */
export function installmentOf(description: string) {
  const match =
    /(?:^|[\s(-])(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})(?:$|[\s)])/iu.exec(
      description,
    );
  if (!match) return null;
  const number = Number(match[1]),
    of = Number(match[2]);
  if (number < 1 || of < 2 || number > of || of > 48) return null;
  return { number, of };
}

/** What the file said for this line, to start the correction from its own text. */
export function amountFromRaw(
  raw: readonly string[],
  format: "csv" | "ofx",
  options: Record<string, unknown>,
) {
  if (format === "ofx") return raw[1]?.trim() ?? "";
  const mapping = options.mapping as CsvOptions["mapping"] | undefined;
  if (!mapping) return "";
  const cell = (column?: number | null) =>
    column === null || column === undefined ? "" : (raw[column] ?? "").trim();
  const single = cell(mapping.amount);
  if (single) return single;
  const debit = cell(mapping.debit);
  if (debit) return debit.startsWith("-") ? debit : `-${debit}`;
  return cell(mapping.credit);
}
