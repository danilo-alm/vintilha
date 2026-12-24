import { describe, expect, it } from "vitest";
import {
  amountFromRaw,
  correctedAmount,
  mappingComplete,
  suggestConfig,
  toCsvOptions,
} from "@/modules/imports/read-models/csv-mapping";
import { decodeFile } from "@/modules/imports/components/decode-file";
import { linesFromCsv } from "@/modules/imports/domain/parsers";

const bytes = (values: number[]) => new Uint8Array(values).buffer;

describe("import file reading", () => {
  it("keeps UTF-8 and falls back to Windows-1252 on a replacement character", () => {
    const utf8 = new TextEncoder().encode("São").buffer;
    expect(decodeFile(utf8)).toEqual({ text: "São", encoding: "utf-8" });
    // "São" in Windows-1252: 0xE3 alone is not valid UTF-8.
    expect(decodeFile(bytes([0x53, 0xe3, 0x6f]))).toEqual({
      text: "São",
      encoding: "windows-1252",
    });
  });
});

describe("mapping suggestion", () => {
  const brazilian =
    "Data;Histórico;Favorecido;Valor;Documento\n01/10/2026;Padaria;;-45,90;\n02/10/2026;Salário;;1.234,56;\n";
  it("reads delimiter, header, formats and columns from a Brazilian statement", () => {
    const config = suggestConfig(brazilian, "account");
    expect(config).toMatchObject({
      delimiter: ";",
      hasHeader: true,
      dateFormat: "dd/mm/yyyy",
      decimalSeparator: ",",
      mode: "amount",
      invertSign: false,
      columns: { date: 0, description: 1, payee: 2, amount: 3, externalId: 4 },
    });
    const lines = linesFromCsv(brazilian, toCsvOptions(config));
    expect(lines.map((line) => [line.date, line.amount])).toEqual([
      ["2026-10-01", "-45.90"],
      ["2026-10-02", "1234.56"],
    ]);
  });
  it("is not flipped to month first by one bad line", () => {
    const content =
      "Data;Descrição;Valor\n01/10/2026;A;-1,00\n02/10/2026;B;-1,00\n04/13/2026;C;-1,00\n05/10/2026;D;-1,00\n";
    expect(suggestConfig(content, "account").dateFormat).toBe("dd/mm/yyyy");
  });
  it("recognizes a month first file when the first part varies less", () => {
    const content =
      "date,description,amount\n10/20/2026,A,-1.00\n10/21/2026,B,-1.00\n10/22/2026,C,-1.00\n";
    expect(suggestConfig(content, "account")).toMatchObject({
      dateFormat: "mm/dd/yyyy",
      decimalSeparator: ".",
    });
  });
  it("uses debit and credit columns, without inverting them on a card", () => {
    const content = "date,description,debit,credit\n2026-10-01,A,12.50,\n";
    const config = suggestConfig(content, "card");
    expect(config).toMatchObject({
      mode: "debitCredit",
      dateFormat: "yyyy-mm-dd",
      invertSign: false,
      columns: { debit: 2, credit: 3 },
    });
    expect(mappingComplete(config, "card")).toBe(true);
  });
  it("inverts a card's single value column by default", () => {
    const content = "Data;Lançamento;Valor\n10/10/2026;Livraria;89,90\n";
    expect(suggestConfig(content, "card")).toMatchObject({
      invertSign: true,
      columns: { date: 0, description: 1, amount: 2 },
    });
  });
  it("starts from the cells when the file has no header", () => {
    const content = "01/10/2026;Padaria da esquina;-45,90\n";
    const config = suggestConfig(content, "account");
    expect(config.hasHeader).toBe(false);
    expect(config.columns).toMatchObject({
      date: 0,
      description: 1,
      amount: 2,
    });
  });
  it("maps a broker's columns and leaves unknown ones for the user", () => {
    const content =
      "Data;Ticker;Tipo;Quantidade;Preço;Taxas\n01/10/2026;ACAO3;Compra;10;25,50;1,20\n";
    const config = suggestConfig(content, "operations");
    expect(config.columns).toMatchObject({
      date: 0,
      ticker: 1,
      type: 2,
      quantity: 3,
      price: 4,
      costs: 5,
    });
    expect(
      mappingComplete(
        suggestConfig("Coluna;Outra\nx;y\n", "operations"),
        "operations",
      ),
    ).toBe(false);
  });
});

describe("correction of rejected lines", () => {
  it("accepts what the server accepts and refuses zero and unclear text", () => {
    expect(correctedAmount("-45,90")).toBe("-45.90");
    expect(correctedAmount("1.234,56")).toBe("1234.56");
    expect(correctedAmount("-99.00")).toBe("-99.00");
    expect(correctedAmount("0,00")).toBeNull();
    expect(correctedAmount("abc")).toBeNull();
    expect(correctedAmount("  ")).toBeNull();
  });
  it("starts from the file's own amount, with debit as money out", () => {
    const options = { mapping: { date: 0, description: 1, amount: 2 } };
    expect(amountFromRaw(["x", "y", " abc "], "csv", options)).toBe("abc");
    const split = {
      mapping: { date: 0, description: 1, debit: 2, credit: 3 },
    };
    expect(amountFromRaw(["x", "y", "12,5", ""], "csv", split)).toBe("-12,5");
    expect(amountFromRaw(["x", "y", "", "7"], "csv", split)).toBe("7");
    expect(amountFromRaw(["20261015", "1x", "memo"], "ofx", {})).toBe("1x");
  });
});
