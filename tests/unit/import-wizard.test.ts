import { describe, expect, it } from "vitest";
import {
  amountFromRaw,
  correctedAmount,
  dateExample,
  formatOfFile,
  looksLikeAmount,
  mappingComplete,
  readingCheck,
  requiredFields,
  suggestConfig,
  toCsvOptions,
  toOperationOptions,
} from "@/modules/imports/read-models/csv-mapping";
import { decodeFile } from "@/modules/imports/components/decode-file";
import { refundablePurchases } from "@/modules/cards/read-models/cards";
import type { Charge } from "@/modules/cards/domain/card";

describe("reading a statement's shape", () => {
  it("maps a Brazilian statement from its accented header", () => {
    const config = suggestConfig(
      "Data;Histórico;Valor\n01/10/2026;Mercado;-100,50\n02/10/2026;Salário;2000,00",
      "account",
    );
    expect(config).toMatchObject({
      delimiter: ";",
      hasHeader: true,
      dateFormat: "dd/mm/yyyy",
      decimalSeparator: ",",
      mode: "amount",
      invertSign: false,
      columns: { date: 0, description: 1, amount: 2 },
    });
  });
  it("finds separate debit and credit columns", () => {
    const config = suggestConfig(
      "Data,Descrição,Débito,Crédito\n2026-10-01,Mercado,100.50,\n2026-10-02,Salário,,2000.00",
      "account",
    );
    expect(config.mode).toBe("debitCredit");
    expect(config.dateFormat).toBe("yyyy-mm-dd");
    expect(config.decimalSeparator).toBe(".");
    expect(config.columns).toMatchObject({ debit: 2, credit: 3 });
  });
  it("guesses columns from their content when there is no header", () => {
    const config = suggestConfig(
      "01/10/2026;Compra no mercado sintético;-100,50\n02/10/2026;Pagamento recebido;50,00",
      "account",
    );
    expect(config.hasHeader).toBe(false);
    expect(config.columns).toMatchObject({
      date: 0,
      amount: 2,
      description: 1,
    });
  });
  // One line that fits only month-first must not flip every other 01/10 to January.
  it("keeps day-first when one odd line also reads as month-first", () => {
    const config = suggestConfig(
      "Data;Desc;Valor\n01/10/2026;A;1,00\n02/10/2026;B;1,00\n03/10/2026;C;1,00\n10/13/2026;D;1,00",
      "account",
    );
    expect(config.dateFormat).toBe("dd/mm/yyyy");
  });
  it("recognizes a truly month-first file", () => {
    const config = suggestConfig(
      "Date,Memo,Amount\n10/13/2026,A,1.00\n10/14/2026,B,1.00\n10/15/2026,C,1.00",
      "account",
    );
    expect(config.dateFormat).toBe("mm/dd/yyyy");
  });
  it("flips the sign of card statements, where a charge is positive", () => {
    const content = "Data;Descrição;Valor\n01/10/2026;Compra;100,00";
    expect(suggestConfig(content, "card").invertSign).toBe(true);
    expect(suggestConfig(content, "account").invertSign).toBe(false);
  });
  it("maps a broker file's own vocabulary", () => {
    const config = suggestConfig(
      "Data do Pregão;Código;C/V;Quantidade;Preço;Taxas\n01/10/2026;PETR4;C;10;30,50;1,20",
      "operations",
    );
    expect(config.columns).toMatchObject({
      date: 0,
      ticker: 1,
      type: 2,
      quantity: 3,
      price: 4,
      costs: 5,
    });
    expect(config.decimalSeparator).toBe(",");
  });
  it("never assigns one column to two fields", () => {
    const { columns } = suggestConfig(
      "Valor;Valor total;Data\n1,00;1,00;01/10/2026",
      "account",
    );
    const used = Object.values(columns).filter((v) => typeof v === "number");
    expect(new Set(used).size).toBe(used.length);
  });
  it("lets the user overrule the header guess", () => {
    const content = "01/10/2026;Mercado;-1,00\n02/10/2026;Padaria;-2,00";
    expect(suggestConfig(content, "account", { headerRow: 0 }).hasHeader).toBe(
      true,
    );
    expect(
      suggestConfig(content, "account", { delimiter: "," }).delimiter,
    ).toBe(",");
  });
  it("survives an empty file", () => {
    expect(suggestConfig("", "account").hasHeader).toBe(false);
  });
});

describe("file reading", () => {
  const encode = (text: string) => new TextEncoder().encode(text).buffer;
  it("reads UTF-8", () => {
    expect(decodeFile(encode("Pão de açúcar"))).toEqual({
      text: "Pão de açúcar",
      encoding: "utf-8",
    });
  });
  it("falls back to Windows-1252, common in Brazilian banks", () => {
    const latin = new Uint8Array([0x50, 0xe3, 0x6f]).buffer;
    expect(decodeFile(latin)).toEqual({
      text: "Pão",
      encoding: "windows-1252",
    });
  });
  it.each([
    ["extrato.csv", "csv"],
    ["EXTRATO.OFX", "ofx"],
    ["extrato.pdf", null],
    ["csv", null],
  ])("classifies %s as %s", (name, format) => {
    expect(formatOfFile(name)).toBe(format);
  });
  it.each([
    ["1.234,50", true],
    ["-10.00", true],
    ["", false],
    ["abc", false],
  ])("judges %j as an amount: %s", (value, expected) => {
    expect(looksLikeAmount(value)).toBe(expected);
  });
});

describe("mapping before the preview", () => {
  const base = {
    delimiter: ";" as const,
    hasHeader: true,
    skipRows: 0,
    dateFormat: "dd/mm/yyyy" as const,
    decimalSeparator: "," as const,
    invertSign: false,
  };
  it.each([
    ["account", "amount", ["date", "description", "amount"]],
    ["account", "debitCredit", ["date", "description", "debit", "credit"]],
    ["card", "amount", ["date", "description", "amount"]],
    ["operations", "amount", ["date", "ticker", "type", "quantity", "price"]],
  ] as const)("requires for %s/%s", (kind, mode, fields) => {
    expect(requiredFields(kind, mode)).toEqual(fields);
  });
  it("is incomplete while a required column is unchosen, even column zero counts", () => {
    const columns = { date: 0, description: 1, amount: null };
    expect(
      mappingComplete({ ...base, mode: "amount", columns }, "account"),
    ).toBe(false);
    expect(
      mappingComplete(
        { ...base, mode: "amount", columns: { ...columns, amount: 2 } },
        "account",
      ),
    ).toBe(true);
  });
  it("sends only the amount columns of the chosen mode", () => {
    const columns = { date: 0, description: 1, amount: 2, debit: 3, credit: 4 };
    expect(toCsvOptions({ ...base, mode: "amount", columns }).mapping).toEqual({
      date: 0,
      description: 1,
      amount: 2,
      debit: null,
      credit: null,
      payee: null,
      externalId: null,
    });
    expect(
      toCsvOptions({ ...base, mode: "debitCredit", columns }).mapping,
    ).toMatchObject({ amount: null, debit: 3, credit: 4 });
  });
  it("defaults missing broker costs to none", () => {
    const columns = { date: 0, ticker: 1, type: 2, quantity: 3, price: 4 };
    expect(
      toOperationOptions({ ...base, mode: "amount", columns }).mapping.costs,
    ).toBeNull();
  });
  it("shows how many lines the mapping can read", () => {
    const content = "Data;D;V\n01/10/2026;A;1,00\nruim;B;1,00\n02/10/2026;C;xx";
    expect(
      readingCheck(
        content,
        {
          ...base,
          mode: "amount",
          columns: { date: 0, description: 1, amount: 2 },
        },
        "account",
      ),
    ).toEqual({ total: 3, readable: 1 });
  });
  it("reads operations by their own rules", () => {
    const content =
      "d;t;o;q;p\n01/10/2026;PETR4;C;10;30,50\n01/10/2026;;C;10;30,50";
    expect(
      readingCheck(
        content,
        {
          ...base,
          mode: "amount",
          columns: { date: 0, ticker: 1, type: 2, quantity: 3, price: 4 },
        },
        "operations",
      ),
    ).toEqual({ total: 2, readable: 1 });
  });
  it("gives no reading while the mapping is incomplete", () => {
    expect(
      readingCheck("x", { ...base, mode: "amount", columns: {} }, "account"),
    ).toBeNull();
  });
  it("shows the first date as read, so an ambiguous 01/10 can be checked", () => {
    const config = {
      ...base,
      mode: "amount" as const,
      columns: { date: 0 },
    };
    expect(dateExample([["Data"], ["ruim"], ["01/10/2026"]], config)).toEqual({
      raw: "01/10/2026",
      date: "2026-10-01",
    });
    expect(dateExample([["Data"], ["ruim"]], config)).toBeNull();
    expect(dateExample([["x"]], { ...config, columns: {} })).toBeNull();
  });
});

describe("correcting a rejected line", () => {
  it.each([
    ["10,50", "10.50"],
    ["-10,50", "-10.50"],
    ["10.50", "10.50"],
    [" 7 ", "7.00"],
  ])("reads %j as %s", (text, amount) => {
    expect(correctedAmount(text)).toBe(amount);
  });
  it.each(["", "   ", "0", "0,00", "-0.00", "abc"])(
    "keeps rejecting %j, like the server",
    (text) => {
      expect(correctedAmount(text)).toBeNull();
    },
  );
  it("starts from the amount the file gave", () => {
    const mapping = { amount: 2, debit: 3, credit: 4 };
    const options = { mapping };
    expect(amountFromRaw(["", "", "10,00"], "csv", options)).toBe("10,00");
    expect(amountFromRaw(["", "", "", "5,00"], "csv", options)).toBe("-5,00");
    expect(amountFromRaw(["", "", "", "-5,00"], "csv", options)).toBe("-5,00");
    expect(amountFromRaw(["", "", "", "", "9,00"], "csv", options)).toBe(
      "9,00",
    );
    expect(amountFromRaw(["a", " 3.00 "], "ofx", {})).toBe("3.00");
    expect(amountFromRaw(["a"], "ofx", {})).toBe("");
    expect(amountFromRaw(["a"], "csv", {})).toBe("");
  });
});

describe("what a card refund may point to", () => {
  const charge = (extra: Partial<Charge>) =>
    ({
      id: "p1",
      kind: "purchase",
      amount: "100.00",
      description: "Compra",
      merchant: "Loja",
      date: "2026-10-01",
      refundOf: null,
      ...extra,
    }) as Charge;
  const day = (date: string) => date.split("-").reverse().join("/");
  it("lists purchases with what they can still receive", () => {
    expect(
      refundablePurchases(
        [
          charge({}),
          charge({ id: "r1", kind: "refund", refundOf: "p1", amount: "30.00" }),
        ],
        day,
      ),
    ).toEqual([
      {
        id: "p1",
        label: "Compra · 01/10/2026",
        merchant: "Loja",
        amount: "100.00",
        available: "70.00",
      },
    ]);
  });
  it("leaves out a purchase already refunded in full", () => {
    expect(
      refundablePurchases(
        [
          charge({}),
          charge({
            id: "r1",
            kind: "refund",
            refundOf: "p1",
            amount: "100.00",
          }),
        ],
        day,
      ),
    ).toEqual([]);
  });
  it("does not count the refund being edited against itself", () => {
    const refund = charge({
      id: "r1",
      kind: "refund",
      refundOf: "p1",
      amount: "100.00",
    });
    expect(refundablePurchases([charge({}), refund], day, refund)).toEqual([
      {
        id: "p1",
        label: "Compra · 01/10/2026",
        merchant: "Loja",
        amount: "100.00",
        available: "100.00",
      },
    ]);
  });
  it("keeps the current choice of an edited refund even with nothing left", () => {
    const edited = charge({
      id: "r2",
      kind: "refund",
      refundOf: "p1",
      amount: "10.00",
    });
    const others = charge({
      id: "r1",
      kind: "refund",
      refundOf: "p1",
      amount: "100.00",
    });
    expect(
      refundablePurchases([charge({}), others, edited], day, edited).map(
        (item) => item.id,
      ),
    ).toEqual(["p1"]);
  });
  it("puts no amount in the label: options would reveal it in privacy mode", () => {
    const [item] = refundablePurchases([charge({})], day);
    expect(item!.label).not.toContain("100");
  });
  it("offers no other kind of charge", () => {
    expect(
      refundablePurchases([charge({ kind: "fee" as Charge["kind"] })], day),
    ).toEqual([]);
  });
});
