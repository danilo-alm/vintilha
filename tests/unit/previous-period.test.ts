import { expect, it } from "vitest";
import { previousPeriod } from "@/modules/planning/domain/calendar";

it.each([
  [
    "a month in progress: the same days",
    "2026-12-01",
    "2026-12-22",
    "2026-11-01",
    "2026-11-22",
  ],
  [
    "a complete short month: the whole month before",
    "2026-02-01",
    "2026-02-28",
    "2026-01-01",
    "2026-01-31",
  ],
  [
    "a day the previous month does not have",
    "2026-03-01",
    "2026-03-30",
    "2026-02-01",
    "2026-02-28",
  ],
  ["a whole quarter", "2026-01-01", "2026-03-31", "2025-10-01", "2025-12-31"],
  [
    "any other period: the days right before",
    "2026-10-10",
    "2026-10-19",
    "2026-09-30",
    "2026-10-09",
  ],
])("compares %s", (_, from, to, previousFrom, previousTo) => {
  expect(previousPeriod(from, to)).toEqual({
    from: previousFrom,
    to: previousTo,
  });
});
