import { normalized } from "@/modules/transactions/domain/ledger";
import {
  csvTable,
  detectDelimiter,
  parseCsv,
  type CsvOptions,
} from "./parsers";

/** What identifies a bank's layout: its column names, or only the number of columns without them. */
export interface CsvLayout {
  header: string[] | null;
  width: number;
}
type Shape = Pick<CsvOptions, "delimiter" | "hasHeader" | "skipRows">;

/**
 * Column names without digits. Batch options are readable in the database, so a data row chosen as
 * the header by mistake must not leave an amount there; it also matches "Saldo em 30/09" next month.
 */
export const headerNames = (row: readonly string[]) =>
  row.map((cell) => normalized(cell.replace(/\d/gu, "")).slice(0, 80));

/** The choices of one file as its batch keeps them, with the layout they belong to. */
export function savedCsvOptions<T extends Shape>(content: string, options: T) {
  // The table starts near the top: the rest of a big file is not read again.
  const head = content.slice(0, 200_000);
  const delimiter = options.delimiter ?? detectDelimiter(content);
  const { header, data } = csvTable(parseCsv(head, delimiter), options);
  const layout: CsvLayout = {
    header: header ? headerNames(header) : null,
    width: (header ?? data[0] ?? []).length,
  };
  return { ...options, delimiter, layout };
}
export type SavedCsvOptions = Shape &
  Pick<CsvOptions, "dateFormat" | "decimalSeparator" | "invertSign"> & {
    delimiter: NonNullable<CsvOptions["delimiter"]>;
    layout: CsvLayout;
    mapping: Record<string, number | null | undefined>;
  };
