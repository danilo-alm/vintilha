import { describe, expect, it } from "vitest";
import { preferencesSchema } from "@/modules/notifications/contracts/validation";
import { defaultPreferences } from "@/modules/notifications/domain/notifications";
import {
  preferencesAnswers,
  preferencesDetailsOf,
  preferencesProblems,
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
});
