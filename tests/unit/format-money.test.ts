import { describe, expect, it } from "vitest";
import { formatMoney } from "@/lib/format-money";
import { formatDecimal } from "@/modules/investments/components/format-decimal";
import { formatReportPdf } from "@/modules/reports/presentation/pdf-document";
import type { ReportDocument } from "@/modules/reports/application/reports";

describe("thousands", () => {
  it.each([
    ["0.05", "R$ 0,05", "R$0.05"],
    ["999.90", "R$ 999,90", "R$999.90"],
    ["1000", "R$ 1.000,00", "R$1,000.00"],
    [
      "12345678901234567890.12",
      "R$ 12.345.678.901.234.567.890,12",
      "R$12,345,678,901,234,567,890.12",
    ],
  ])("keeps every digit of %s", (value, pt, en) => {
    expect(formatMoney(value, "pt-BR").replace("\u00a0", " ")).toBe(pt);
    expect(formatMoney(value, "en")).toBe(en);
  });
});

describe("the minus of a displayed value", () => {
  it.each(["pt-BR", "en"])("is one character everywhere in %s", (locale) => {
    expect(formatMoney("-1234.56", locale)).toMatch(/^\u2212R\$/u);
    expect(formatMoney("1234.56", locale)).not.toMatch(/[-\u2212]/u);
    expect(formatDecimal("-0.5", locale)).toMatch(/^\u22120[.,]5$/u);
  });
  it("stays a hyphen in the PDF, whose font has no other", () => {
    const document = {
      type: "expenses",
      from: "2026-10-01",
      to: "2026-10-31",
      currency: "BRL",
      basis: "cash",
      accountNames: [],
      generatedAt: "2026-11-01T12:00:00Z",
      limitations: [],
      sections: [
        {
          key: "movements",
          columns: ["amount"],
          rows: [[{ kind: "money", value: "-1234.56" }]],
        },
      ],
    } as unknown as ReportDocument;
    const pdf = formatReportPdf(document, 1, "pt-BR", (key) => key);
    expect(pdf.sections[0]!.rows).toEqual([["-R$ 1.234,56"]]);
  });
  it("writes a budget past its limit as how far past, not as a negative amount left", () => {
    const money = (value: string) => ({ kind: "money", value });
    const document = {
      type: "budgets",
      from: "2026-10-01",
      to: "2026-10-31",
      currency: "BRL",
      basis: "budget",
      accountNames: [],
      generatedAt: "2026-11-01T12:00:00Z",
      limitations: [],
      sections: [
        {
          key: "budgets",
          columns: ["limit", "realized", "committed", "available"],
          rows: [
            ["15.00", "649.00", "0.00", "-634.00"].map(money),
            ["15.00", "5.00", "0.00", "10.00"].map(money),
          ],
        },
      ],
    } as unknown as ReportDocument;
    const { rows } = formatReportPdf(document, 1, "pt-BR", (key) => key)
      .sections[0]!;
    expect(rows.map((row) => row[3])).toEqual([
      "R$ 634,00 overLimit",
      "R$ 10,00",
    ]);
  });
});
