import { describe, expect, it } from "vitest";
import { createToken, revokeToken } from "@/modules/api-tokens/commands/tokens";
import {
  addAttachment,
  removeAttachment,
} from "@/modules/attachments/commands/attachments";
import {
  markNotificationsRead,
  savePreferences,
} from "@/modules/notifications/commands/notifications";
import {
  appendReportVersion,
  closePeriod,
  createSchedule,
  runScheduleOccurrence,
} from "@/modules/reports/commands/reports";
import type {
  ReportDocument,
  ReportsState,
} from "@/modules/reports/domain/state";
import { dismissReviewItem } from "@/modules/review/commands/review";
import { emptyLedgerState } from "@/modules/transactions/domain/ledger";

let counter = 0;
const context = {
  now: "2026-11-12T10:00:00.000Z",
  today: "2026-11-12",
  newId: () => `00000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
};
const document = (from: string, to: string): ReportDocument => ({
  type: "summary",
  from,
  to,
  currency: "BRL",
  basis: "posted-account-movements",
  accountNames: [],
  generatedAt: context.now,
  sections: [],
  limitations: [],
});
const reports = (): ReportsState => ({
  versions: [],
  schedules: [],
  closings: [],
});

describe("report commands", () => {
  it("numbers versions per type and period and never replaces one", () => {
    const state = reports();
    const doc = document("2026-10-01", "2026-10-31");
    expect(
      appendReportVersion(state, { document: doc, origin: "manual" }, context)
        .number,
    ).toBe(1);
    expect(
      appendReportVersion(state, { document: doc, origin: "manual" }, context)
        .number,
    ).toBe(2);
    expect(
      appendReportVersion(
        state,
        { document: document("2026-09-01", "2026-09-30"), origin: "manual" },
        context,
      ).number,
    ).toBe(1);
  });

  it("generates a due occurrence once, even when delivered twice", () => {
    const state = reports();
    const schedule = createSchedule(
      state,
      { type: "summary", frequency: "monthly", nextRun: "2026-11-01" },
      context,
    );
    const input = {
      schedule: { ...schedule },
      document: document("2026-10-01", "2026-10-31"),
      nextRun: "2026-12-01",
    };
    expect(runScheduleOccurrence(state, input, context)).not.toBeNull();
    expect(runScheduleOccurrence(state, input, context)).toBeNull();
    expect(state.versions).toHaveLength(1);
    expect(state.schedules[0]!.nextRun).toBe("2026-12-01");
  });

  it("closes a month once with its totals", () => {
    const state = reports();
    const input = {
      month: "2026-10",
      note: "",
      document: document("2026-10-01", "2026-10-31"),
      totals: { income: "10.00", expense: "3.33", result: "6.67" },
    };
    expect(closePeriod(state, input, context)).toMatchObject({
      status: "closed",
      totals: { result: "6.67" },
    });
    expect(() => closePeriod(state, input, context)).toThrowError(
      expect.objectContaining({ code: "conflict" }),
    );
  });
});

describe("attachment, review, notification and token commands", () => {
  it("attaches only to an existing movement", () => {
    const state = structuredClone(emptyLedgerState());
    const input = {
      id: context.newId(),
      entryId: context.newId(),
      fileName: "recibo.pdf",
      contentType: "application/pdf",
      size: 10,
      objectKey: "tenants/x/attachments/y",
    };
    expect(() => addAttachment(state, input, context)).toThrowError(
      expect.objectContaining({ code: "notFound" }),
    );
    expect(() => removeAttachment(state, { id: input.id })).toThrowError(
      expect.objectContaining({ code: "notFound" }),
    );
  });

  it("keeps one dismissal per review item, updating its signature", () => {
    const state = structuredClone(emptyLedgerState());
    dismissReviewItem(state, { key: "k", signature: "1" }, context);
    dismissReviewItem(state, { key: "k", signature: "2" }, context);
    expect(state.dismissals).toEqual([
      expect.objectContaining({ key: "k", signature: "2" }),
    ]);
  });

  it("refuses stale preferences and marks notifications read", () => {
    const state = { notifications: [], preferences: [] };
    const saved = savePreferences(
      state,
      {
        version: 0,
        types: {},
        digestHour: 8,
        digestWeekday: 1,
        quietStart: null,
        quietEnd: null,
        mutedUntil: null,
        dueSoonDays: 3,
      } as never,
      context,
    );
    expect(state.preferences).toEqual([saved]);
    expect(() =>
      savePreferences(
        state,
        { ...saved, version: saved.version + 5 } as never,
        context,
      ),
    ).toThrowError(expect.objectContaining({ code: "conflict" }));
    expect(markNotificationsRead(state, { ids: "all" }, context)).toEqual({
      ok: true,
      unread: 0,
    });
  });

  it("keeps the first revocation instant and at most 20 active tokens", () => {
    const state = { tokens: [] as never[] };
    const token = () =>
      createToken(
        state,
        {
          id: context.newId(),
          hash: "h",
          name: "Token sintético",
          scopes: ["ledger", "ledger"],
          expiresAt: null,
        },
        context,
      );
    const first = token();
    expect(first.scopes).toEqual(["ledger"]);
    revokeToken(state, { id: first.id }, context);
    revokeToken(state, { id: first.id }, { now: "2027-01-01T00:00:00.000Z" });
    expect(first.revokedAt).toBe(context.now);
    for (let i = 0; i < 20; i += 1) token();
    expect(() => token()).toThrowError(
      expect.objectContaining({ code: "capacity" }),
    );
  });
});
