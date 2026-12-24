import { describe, expect, it } from "vitest";
import {
  rememberedConfig,
  suggestConfig,
  toCsvOptions,
  toOperationOptions,
  type MappingConfig,
  type TargetKind,
} from "@/modules/imports/read-models/csv-mapping";
import { savedCsvOptions } from "@/modules/imports/domain/csv-layout";
import { linesFromCsv } from "@/modules/imports/domain/parsers";
import { rememberedLayouts } from "@/modules/imports/read-models/imports";
import { linesFromCsvRows } from "@/modules/investments/domain/operations-import";

const table =
  "Data;Histórico;Valor\n01/10/2026;Padaria;-45,90\n02/10/2026;Salário;1.234,56\n";
const above =
  "Extrato de conta corrente\nTitular;Pessoa Sintética\nPeríodo;01/10/2026 a 31/10/2026\n\n";

const batch = (
  content: string,
  config: MappingConfig,
  {
    kind = "account" as TargetKind,
    id = "conta-1",
    recordedAt = "2026-11-01T10:00:00.000Z",
    imported = 2,
    duplicate = 0,
  } = {},
) => ({
  target: { type: kind, id },
  format: "csv" as const,
  recordedAt,
  options: savedCsvOptions(
    content,
    kind === "operations" ? toOperationOptions(config) : toCsvOptions(config),
  ) as unknown as Record<string, unknown>,
  counts: { imported, duplicate, skipped: 0, rejected: 0 },
});

describe("table below other rows", () => {
  it("finds the header under the holder and the period, and keeps the file's line numbers", () => {
    const config = suggestConfig(above + table, "account");
    expect(config).toMatchObject({
      hasHeader: true,
      skipRows: 3,
      columns: { date: 0, description: 1, amount: 2 },
    });
    const lines = linesFromCsv(above + table, toCsvOptions(config));
    expect(lines.map(({ line, date, amount }) => [line, date, amount])).toEqual(
      [
        [5, "2026-10-01", "-45.90"],
        [6, "2026-10-02", "1234.56"],
      ],
    );
  });
  it("uses the row above the data when its names are unknown", () => {
    const content = "Extrato\nQuando;O quê;Quanto\n01/10/2026;Padaria;-45,90\n";
    expect(suggestConfig(content, "account")).toMatchObject({
      hasHeader: true,
      skipRows: 1,
      columns: { date: 0, description: 1, amount: 2 },
    });
  });
  it("skips the rows above a table without a header", () => {
    const content = "Extrato sintético\n01/10/2026;Padaria;-45,90\n";
    expect(suggestConfig(content, "account")).toMatchObject({
      hasHeader: false,
      skipRows: 1,
    });
  });
  it("does not drop a broken first line of a table without a header", () => {
    const content =
      "quebrada;Linha ruim;-1,00\n01/10/2026;Padaria;-45,90\n02/10/2026;Feira;-5,00\n";
    const config = suggestConfig(content, "account");
    expect(config).toMatchObject({ hasHeader: false, skipRows: 0 });
    expect(linesFromCsv(content, toCsvOptions(config))[0]?.reason).toBe(
      "invalidDate",
    );
  });
  it("lets the person choose the header row, or none", () => {
    expect(
      suggestConfig(above + table, "account", { headerRow: 1 }),
    ).toMatchObject({ hasHeader: true, skipRows: 1 });
    expect(
      suggestConfig(above + table, "account", { headerRow: null }),
    ).toMatchObject({ hasHeader: false, skipRows: 4 });
  });
  it("reads a broker file below other rows", () => {
    const content =
      "Corretora sintética\nData;Ticker;Tipo;Quantidade;Preço\n01/10/2026;ACAO3;Compra;10;25,50\n";
    const config = suggestConfig(content, "operations");
    expect(config).toMatchObject({ hasHeader: true, skipRows: 1 });
    const rows = linesFromCsvRows(
      { content, accountId: "a", ...toOperationOptions(config) },
      [],
      [],
    );
    expect(rows).toMatchObject([{ line: 3, ticker: "ACAO3", quantity: "10" }]);
  });
});

describe("remembered columns", () => {
  const ambiguous =
    "Data;Data valor;Texto;Detalhe livre;Valor\n01/10/2026;03/10/2026;A;Padaria;45,90\n";
  const chosen: MappingConfig = {
    ...suggestConfig(ambiguous, "account"),
    invertSign: true,
    columns: { date: 1, description: 3, amount: 4 },
  };
  it("applies the person's choices to the next file, wherever its header is", () => {
    const layouts = rememberedLayouts([batch(ambiguous, chosen)]);
    const config = rememberedConfig(
      above + ambiguous,
      "account",
      "conta-1",
      layouts,
    );
    expect(config).toMatchObject({
      skipRows: 3,
      invertSign: true,
      mode: "amount",
      columns: { date: 1, description: 3, amount: 4 },
    });
  });
  it("ignores another destination, another layout and another kind", () => {
    const layouts = rememberedLayouts([batch(ambiguous, chosen)]);
    expect(rememberedConfig(ambiguous, "account", "outra", layouts)).toBeNull();
    expect(rememberedConfig(ambiguous, "card", "conta-1", layouts)).toBeNull();
    expect(rememberedConfig(table, "account", "conta-1", layouts)).toBeNull();
  });
  it("guesses again when the remembered choices read nothing", () => {
    const layouts = rememberedLayouts([batch(ambiguous, chosen)]);
    const changed = ambiguous.replaceAll("/10/2026", " de outubro");
    expect(rememberedConfig(changed, "account", "conta-1", layouts)).toBeNull();
  });
  it("matches a file without a header by its number of columns", () => {
    const content = "01/10/2026;A;Padaria;45,90\n";
    const config = {
      ...suggestConfig(content, "account"),
      columns: { date: 0, description: 1, amount: 3 },
    };
    const layouts = rememberedLayouts([batch(content, config)]);
    const find = (text: string) =>
      rememberedConfig(text, "account", "conta-1", layouts)?.columns;
    expect(find("05/11/2026;B;Mercado grande;5,00\n")).toMatchObject({
      description: 1,
    });
    expect(find("05/11/2026;Mercado;5,00\n")).toBeUndefined();
  });
  it("keeps separate debit and credit columns", () => {
    const content = "Data;Texto;Débito;Crédito\n01/10/2026;Padaria;45,90;\n";
    const config = suggestConfig(content, "account");
    const layouts = rememberedLayouts([batch(content, config)]);
    expect(
      rememberedConfig(content, "account", "conta-1", layouts),
    ).toMatchObject({ mode: "debitCredit", columns: { debit: 2, credit: 3 } });
  });
  it("keeps a broker's columns", () => {
    const content =
      "Data;Ticker;Tipo;Quantidade;Preço\n01/10/2026;ACAO3;Compra;10;25,50\n";
    const config = suggestConfig(content, "operations");
    const layouts = rememberedLayouts([
      batch(content, config, { kind: "operations" }),
    ]);
    expect(
      rememberedConfig(content, "operations", "conta-1", layouts),
    ).toMatchObject({ mode: "amount", columns: { quantity: 3, price: 4 } });
  });
  it("prefers the newest choice and learns nothing from a file that gave no line", () => {
    const at = (day: number) => `2026-11-0${day}T10:00:00.000Z`;
    const layouts = rememberedLayouts([
      batch(ambiguous, chosen, { recordedAt: at(1) }),
      batch(
        ambiguous,
        { ...chosen, invertSign: false },
        { recordedAt: at(2), imported: 0, duplicate: 2 },
      ),
      batch(
        ambiguous,
        { ...chosen, decimalSeparator: "." },
        { recordedAt: at(3), imported: 0 },
      ),
    ]);
    expect(layouts).toHaveLength(1);
    expect(layouts[0]!.options).toMatchObject({
      invertSign: false,
      decimalSeparator: ",",
    });
  });
  it("never keeps a digit when a data row was chosen as the header", () => {
    const config = suggestConfig(table, "account", { headerRow: 1 });
    const { layout } = savedCsvOptions(table, toCsvOptions(config));
    expect(layout.header).toHaveLength(3);
    expect(JSON.stringify(layout.header)).not.toMatch(/\d/u);
  });
});
