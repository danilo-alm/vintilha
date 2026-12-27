import { describe, expect, it } from "vitest";
import { preferencesSchema } from "@/modules/notifications/contracts/validation";
import { defaultPreferences } from "@/modules/notifications/domain/notifications";
import {
  frequencySummary,
  preferencesAnswers,
  preferencesDetailsOf,
  preferencesProblems,
  quietSummary,
} from "@/modules/notifications/read-models/preferences-answers";

const answers = preferencesAnswers(
  defaultPreferences("11111111-1111-4111-8111-111111111111"),
);

describe("alert preferences", () => {
  it("sends what the contract accepts", () => {
    const details = preferencesDetailsOf(answers, 3);
    expect(preferencesSchema.safeParse(details).success).toBe(true);
    expect(details).toMatchObject({
      version: 3,
      quietStart: null,
      quietEnd: null,
      mutedUntil: null,
      dueSoonDays: 5,
    });
  });
  it("mutes until the last second of the day in Brazil, and reads the same day back", () => {
    const { mutedUntil } = preferencesDetailsOf(
      { ...answers, mutedUntil: "2026-12-31" },
      0,
    );
    expect(mutedUntil).toBe("2027-01-01T02:59:59.000Z");
    expect(
      preferencesAnswers({ ...defaultPreferences("x"), mutedUntil }).mutedUntil,
    ).toBe("2026-12-31");
  });
  it("forgets a silence that already ended, and keeps the one of today", () => {
    const muted = {
      ...defaultPreferences("x"),
      mutedUntil: "2027-01-01T02:59:59.000Z",
    };
    expect(preferencesAnswers(muted, "2026-12-31").mutedUntil).toBe(
      "2026-12-31",
    );
    expect(preferencesAnswers(muted, "2027-01-01").mutedUntil).toBe("");
  });
  it("refuses half a quiet period, an empty one and days out of range", () => {
    expect(preferencesProblems({ ...answers, quietStart: "22" })).toEqual([
      "quiet",
    ]);
    expect(
      preferencesProblems({ ...answers, quietStart: "22", quietEnd: "22" }),
    ).toEqual(["quiet"]);
    expect(
      preferencesProblems({ ...answers, quietStart: "22", quietEnd: "7" }),
    ).toEqual([]);
    expect(preferencesProblems({ ...answers, days: "31" })).toEqual(["days"]);
    expect(preferencesProblems({ ...answers, days: "" })).toEqual(["days"]);
  });
  it("sums up the frequency of the alerts that are on", () => {
    const { types } = answers;
    const weekly = { enabled: true, frequency: "weekly" } as const;
    const off = { enabled: false, frequency: "daily" } as const;
    expect(frequencySummary(types)).toEqual({
      frequency: "immediate",
      count: 8,
      total: 8,
    });
    expect(
      frequencySummary({ ...types, budget: weekly, "due-soon": off }),
    ).toEqual({ frequency: "immediate", count: 6, total: 7 });
    const all = (value: typeof weekly | typeof off) =>
      Object.fromEntries(
        Object.keys(types).map((type) => [type, value]),
      ) as typeof types;
    expect(frequencySummary(all(off))).toEqual({
      frequency: "daily",
      count: 8,
      total: 8,
    });
    expect(
      frequencySummary({
        ...all(off),
        budget: weekly,
        "due-soon": { enabled: true, frequency: "immediate" },
      }),
    ).toEqual({ frequency: "immediate", count: 1, total: 2 });
  });
  it("sums up what is silent now", () => {
    const today = "2026-11-10";
    const nothing = { incomplete: false, hours: null, mutedUntil: null };
    expect(quietSummary(answers, today)).toEqual(nothing);
    expect(
      quietSummary({ ...answers, mutedUntil: "2026-11-09" }, today),
    ).toEqual(nothing);
    expect(
      quietSummary(
        { ...answers, quietStart: "0", quietEnd: "7", mutedUntil: today },
        today,
      ),
    ).toEqual({
      incomplete: false,
      hours: { start: "0", end: "7" },
      mutedUntil: today,
    });
    expect(quietSummary({ ...answers, quietEnd: "7" }, today)).toEqual({
      ...nothing,
      incomplete: true,
    });
  });
});
