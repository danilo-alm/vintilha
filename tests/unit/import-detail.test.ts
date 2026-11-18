import { describe, expect, it } from "vitest";
import { importDetailPage } from "@/modules/imports/read-models/imports";

describe("import detail screen", () => {
  it("returns the selected rows with a minimal destination", () => {
    const batch = {
      id: "synthetic-batch",
      version: 4,
      target: { type: "account", id: "synthetic-account" },
      format: "csv",
      fileName: "extrato-sintetico.csv",
      recordedAt: "2026-11-11T12:00:00.000Z",
      options: { mapping: { date: 0, description: 1, amount: 2 } },
      counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 1 },
      rows: [
        {
          line: 2,
          raw: ["2026-11-01", "Compra já lançada", "-10.00"],
          date: "2026-11-01",
          amount: "-10.00",
          description: "Compra já lançada",
          payee: "Loja sintética",
          fingerprint: "private-fingerprint",
          status: "duplicate",
          reason: "alreadyImported",
          recordId: "synthetic-entry",
        },
        {
          line: 3,
          raw: ["2026-11-02", "Compra rejeitada", "-3.40"],
          date: null,
          amount: null,
          description: "Compra rejeitada",
          payee: "",
          fingerprint: null,
          status: "rejected",
          reason: "invalidAmount",
          recordId: null,
        },
      ],
    };
    const accounts = [
      {
        id: "synthetic-account",
        nickname: "Conta sintética",
        currency: "BRL",
        institutionId: "bb",
        archived: false,
        version: 8,
      },
      {
        id: "synthetic-other",
        nickname: "Conta não relacionada",
        currency: "USD",
        institutionId: null,
        archived: false,
        version: 9,
      },
    ];
    const page = JSON.parse(
      JSON.stringify(
        importDetailPage(
          batch as never,
          { accounts: accounts as never, cards: [] },
          { status: "duplicate", fixed: "3" },
        ),
      ),
    );
    expect(page).toEqual({
      batch: {
        id: "synthetic-batch",
        target: { type: "account", id: "synthetic-account" },
        format: "csv",
        fileName: "extrato-sintetico.csv",
        recordedAt: "2026-11-11T12:00:00.000Z",
        counts: { imported: 1, duplicate: 1, skipped: 0, rejected: 1 },
        lines: [
          {
            line: 2,
            date: "2026-11-01",
            amount: "-10.00",
            description: "Compra já lançada",
            payee: "Loja sintética",
            recordId: "synthetic-entry",
            status: "duplicate",
          },
        ],
        lineCount: 1,
        rejected: [
          {
            line: 3,
            raw: ["2026-11-02", "Compra rejeitada", "-3.40"],
            reason: "invalidAmount",
            date: "",
            amount: "-3.40",
            description: "Compra rejeitada",
          },
        ],
        status: "duplicate",
        fixed: 3,
        cycle: null,
      },
      target: {
        id: "synthetic-account",
        nickname: "Conta sintética",
        currency: "BRL",
        institutionId: "bb",
      },
      lineLimit: 500,
    });
  });
});
