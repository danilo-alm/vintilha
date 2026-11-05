import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SyntheticWorkspace } from "@/adapters/synthetic/workspace";
import { Accounts } from "@/modules/accounts/application/accounts";
import { accountDetailsSchema } from "@/modules/accounts/application/validation";
import { initialAccess } from "@/modules/administration/application/administration";
import { referenceSchema } from "@/modules/balances/application/balances";
import { cardDetailsSchema } from "@/modules/cards/application/validation";
import { assetDetailsSchema } from "@/modules/investments/application/validation";
import {
  budgetDetailsSchema,
  envelopeSchema,
} from "@/modules/planning/application/validation";
import { Reconciliations } from "@/modules/reconciliation/application/reconciliations";
import {
  detailsSchema,
  filtersSchema,
} from "@/modules/transactions/application/validation";

describe("submitted free-text limits", () => {
  it.each([
    ["account name", accountDetailsSchema.shape.nickname, 80],
    ["participant name", initialAccess.shape.name, 80],
    ["card name", cardDetailsSchema.shape.nickname, 80],
    ["asset name", assetDetailsSchema.shape.name, 80],
    ["budget name", budgetDetailsSchema.shape.name, 80],
    ["envelope name", envelopeSchema.shape.name, 80],
    ["balance note", referenceSchema.shape.note, 300],
    ["entry description", detailsSchema.shape.description, 160],
    ["entry notes", detailsSchema.shape.notes, 500],
    ["search", filtersSchema.shape.q, 160],
  ] as const)("bounds %s before normalization", (_name, schema, limit) => {
    const atLimit = "á".repeat(limit);
    expect(schema.parse(atLimit)).toBe(atLimit);
    expect(schema.safeParse(atLimit + "á").success).toBe(false);
    // Whitespace must not let a caller bypass the submitted-size limit.
    expect(schema.safeParse(" ".repeat(limit) + "ok").success).toBe(false);
    expect(schema.parse("  válido  ")).toBe("válido");
  });

  it("also bounds the submitted ticker before normalizing it", () => {
    const ticker = assetDetailsSchema.shape.ticker;
    expect(ticker.parse("  petr4  ")).toBe("PETR4");
    expect(ticker.safeParse(" ".repeat(12) + "petr4").success).toBe(false);
  });

  it("rejects oversized reconciliation notes and adjustments without writing an entry", async () => {
    const workspace = new SyntheticWorkspace();
    const session = workspace.start().token;
    const accounts = new Accounts(workspace, workspace);
    const account = await accounts.create(session, {
      nickname: "Conta sintética",
      institutionId: null,
      type: "checking",
      currency: "BRL",
      favorite: false,
    });
    const reconciliations = new Reconciliations(
      workspace,
      workspace,
      {
        list: async () => [
          {
            accountId: account.id,
            version: 1,
            amount: "100.00",
            date: "2026-11-01",
            note: "",
            recordedAt: "2026-11-01T12:00:00.000Z",
            history: [],
          },
        ],
        save: async () => {
          throw new Error("Not used by reconciliation");
        },
      },
      workspace,
      { id: randomUUID, now: () => "2026-11-03T12:00:00.000Z" },
    );
    const input = {
      requestId: randomUUID(),
      accountId: account.id,
      from: "2026-11-01",
      to: "2026-11-03",
      statementBalance: "150.00",
    };
    await expect(
      reconciliations.start(session, { ...input, note: "x".repeat(301) }),
    ).rejects.toMatchObject({ code: "invalid" });
    expect(await reconciliations.list(session)).toHaveLength(0);
    const started = await reconciliations.start(session, {
      ...input,
      note: "x".repeat(300),
    });
    // SyntheticWorkspace does not generate versions; seed the persisted version explicitly.
    await workspace.changeLedger(
      await workspace.authorize(session, "ledger:write"),
      (state) => {
        state.reconciliations[0]!.version = 1;
      },
    );
    const item = await reconciliations.get(session, started.id);
    for (const justification of ["x".repeat(301), " ".repeat(300) + "ok"])
      await expect(
        reconciliations.adjust(session, item.id, {
          version: item.version,
          justification,
        }),
      ).rejects.toMatchObject({ code: "invalid" });
    const context = await workspace.authorize(session, "ledger:read");
    expect((await workspace.readLedger(context)).entries).toHaveLength(0);
    for (const justification of ["", "   ", "a", "ab", "ç".repeat(300)]) {
      // A fresh period/difference for each adjustment avoids counting an already corrected balance.
      const next = await reconciliations.start(session, {
        ...input,
        requestId: randomUUID(),
        statementBalance: String(
          200 + (await workspace.readLedger(context)).entries.length * 50,
        ),
      });
      await workspace.changeLedger(
        await workspace.authorize(session, "ledger:write"),
        (state) => {
          state.reconciliations.find((r) => r.id === next.id)!.version = 1;
        },
      );
      const result = await reconciliations.adjust(session, next.id, {
        version: 1,
        justification,
      });
      expect(result.entry.description).toBe(justification.trim());
      expect(result.entry.origin.type).toBe("reconciliation");
    }
    expect((await workspace.readLedger(context)).entries).toHaveLength(5);
  });
});
