import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  addMonths,
  addMonthsToMonth,
  clampIsoDate,
  dayOfWeek,
  daysInMonth,
  firstDayOfWeek,
  formatIsoDate,
  formatTemporalValue,
  fromDayNumber,
  isAfterMax,
  isBeforeMin,
  isMonthOutOfRange,
  isOutOfRange,
  maskTemporalInput,
  monthGrid,
  parseIsoDate,
  parseIsoMonth,
  parseTemporalInput,
  temporalPattern,
  temporalPlaceholder,
  toDayNumber,
  todayParts,
} from "@/lib/calendar-date";

const ptDate = temporalPattern("pt-BR", "date");
const enDate = temporalPattern("en", "date");
const ptMonth = temporalPattern("pt-BR", "month");
const enMonth = temporalPattern("en", "month");

describe("calendar arithmetic", () => {
  it("knows leap years, including century rules", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
  });

  it("round-trips day numbers across eras", () => {
    expect(toDayNumber({ year: 1970, month: 1, day: 1 })).toBe(0);
    for (const date of [
      { year: 1600, month: 2, day: 29 },
      { year: 1969, month: 12, day: 31 },
      { year: 2024, month: 2, day: 29 },
      { year: 2026, month: 11, day: 3 },
      { year: 2400, month: 12, day: 31 },
    ])
      expect(fromDayNumber(toDayNumber(date))).toEqual(date);
  });

  it("gets the weekday right", () => {
    expect(dayOfWeek({ year: 1970, month: 1, day: 1 })).toBe(4);
    expect(dayOfWeek({ year: 2026, month: 11, day: 3 })).toBe(2);
    expect(dayOfWeek({ year: 2024, month: 2, day: 29 })).toBe(4);
    expect(dayOfWeek({ year: 1969, month: 12, day: 28 })).toBe(0);
  });

  it("crosses month, year and leap-day boundaries", () => {
    expect(addDays({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 1,
    });
    expect(addDays({ year: 2024, month: 2, day: 28 }, 1)).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(addDays({ year: 2026, month: 2, day: 28 }, 1)).toEqual({
      year: 2026,
      month: 3,
      day: 1,
    });
    expect(addDays({ year: 2026, month: 1, day: 1 }, -1)).toEqual({
      year: 2025,
      month: 12,
      day: 31,
    });
  });

  it("keeps the day when moving by months, or the last day that exists", () => {
    expect(addMonths({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(addMonths({ year: 2024, month: 1, day: 31 }, 1)).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(addMonths({ year: 2024, month: 2, day: 29 }, 12)).toEqual({
      year: 2025,
      month: 2,
      day: 28,
    });
    expect(addMonths({ year: 2026, month: 1, day: 15 }, -1)).toEqual({
      year: 2025,
      month: 12,
      day: 15,
    });
    expect(addMonthsToMonth({ year: 2026, month: 12 }, 1)).toEqual({
      year: 2027,
      month: 1,
    });
  });

  it("builds a six-week grid from the locale's first day", () => {
    const sunday = monthGrid(2026, 11, 0);
    expect(sunday).toHaveLength(42);
    expect(sunday[0]).toEqual({ year: 2026, month: 11, day: 1 });
    const monday = monthGrid(2026, 11, 1);
    expect(monday[0]).toEqual({ year: 2026, month: 10, day: 26 });
    const february = monthGrid(2024, 2, 0);
    expect(february[0]).toEqual({ year: 2024, month: 1, day: 28 });
    expect(february.filter((date) => date.month === 2)).toHaveLength(29);
    expect(dayOfWeek(monthGrid(2026, 3, 0)[0]!)).toBe(0);
  });

  it("reads the first weekday from the locale", () => {
    expect(firstDayOfWeek("pt-BR")).toBe(0);
    expect(firstDayOfWeek("en")).toBe(0);
    expect(firstDayOfWeek("en-GB")).toBe(1);
  });
});

describe("ISO values", () => {
  it("accepts only real calendar values", () => {
    expect(parseIsoDate("2024-02-29")).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    for (const bad of [
      "2026-02-29",
      "2026-13-01",
      "2026-00-10",
      "2026-04-31",
      "2026-1-1",
      "0026-01-01",
      "",
    ])
      expect(parseIsoDate(bad)).toBeNull();
    expect(parseIsoMonth("2026-11")).toEqual({ year: 2026, month: 11 });
    expect(parseIsoMonth("2026-13")).toBeNull();
    expect(parseIsoMonth("2026-11-01")).toBeNull();
  });

  it("zero-pads what it writes", () => {
    expect(formatIsoDate({ year: 2026, month: 3, day: 7 })).toBe("2026-03-07");
  });

  it("compares limits and treats an empty value as inside them", () => {
    expect(isBeforeMin("2026-01-01", "2026-01-02")).toBe(true);
    expect(isBeforeMin("2026-01-02", "2026-01-02")).toBe(false);
    expect(isAfterMax("2026-12-31", "2026-12-30")).toBe(true);
    expect(isOutOfRange("", "2026-01-01", "2026-12-31")).toBe(false);
    expect(isOutOfRange("2026-06-15", "2026-01-01", "2026-12-31")).toBe(false);
    expect(isMonthOutOfRange({ year: 2026, month: 1 }, "2026-01-20")).toBe(
      false,
    );
    expect(isMonthOutOfRange({ year: 2025, month: 12 }, "2026-01-20")).toBe(
      true,
    );
    expect(
      clampIsoDate({ year: 2026, month: 1, day: 1 }, "2026-02-10", undefined),
    ).toEqual({ year: 2026, month: 2, day: 10 });
  });
});

describe("locale patterns", () => {
  it("follows the order Intl gives each locale", () => {
    expect(ptDate).toEqual({ order: ["day", "month", "year"], separator: "/" });
    expect(enDate).toEqual({ order: ["month", "day", "year"], separator: "/" });
    expect(ptMonth.order).toEqual(["month", "year"]);
    expect(enMonth.order).toEqual(["month", "year"]);
    expect(
      temporalPlaceholder(ptDate, { day: "dd", month: "mm", year: "aaaa" }),
    ).toBe("dd/mm/aaaa");
    expect(
      temporalPlaceholder(enDate, { day: "dd", month: "mm", year: "yyyy" }),
    ).toBe("mm/dd/yyyy");
  });
});

describe("typing mask", () => {
  it("adds separators while typing", () => {
    expect(maskTemporalInput("0", ptDate)).toBe("0");
    expect(maskTemporalInput("03", ptDate)).toBe("03/");
    expect(maskTemporalInput("0311", ptDate)).toBe("03/11/");
    expect(maskTemporalInput("03112026", ptDate)).toBe("03/11/2026");
    expect(maskTemporalInput("112026", ptMonth)).toBe("11/2026");
  });

  it("pads a segment that cannot continue", () => {
    expect(maskTemporalInput("5", ptDate)).toBe("05/");
    expect(maskTemporalInput("3/", ptDate)).toBe("03/");
    expect(maskTemporalInput("03/2", ptDate)).toBe("03/02/");
    expect(maskTemporalInput("5", enDate)).toBe("05/");
    expect(maskTemporalInput("5", ptMonth)).toBe("05/");
    // A first digit that can still continue waits for the next one.
    expect(maskTemporalInput("3", ptDate)).toBe("3");
    expect(maskTemporalInput("1", ptMonth)).toBe("1");
  });

  it("ignores anything else and stops at the end", () => {
    expect(maskTemporalInput("ab03x11y2026zz99", ptDate)).toBe("03/11/2026");
  });

  it("lets backspace get past a separator", () => {
    expect(maskTemporalInput("03/", ptDate, { deleting: true })).toBe("03");
    expect(maskTemporalInput("03/11/", ptDate, { deleting: true })).toBe(
      "03/11",
    );
    expect(maskTemporalInput("5", ptDate, { deleting: true })).toBe("5");
  });
});

describe("typed values", () => {
  it("reads in the locale's order", () => {
    expect(parseTemporalInput("03/11/2026", ptDate)).toBe("2026-11-03");
    expect(parseTemporalInput("03/11/2026", enDate)).toBe("2026-03-11");
    expect(parseTemporalInput("11/2026", ptMonth)).toBe("2026-11");
    expect(parseTemporalInput("3/1/2026", ptDate)).toBe("2026-01-03");
  });

  it("refuses what is incomplete or not a real date", () => {
    for (const bad of [
      "",
      "03/11",
      "03/11/202",
      "31/02/2026",
      "29/02/2026",
      "31/04/2026",
      "00/10/2026",
      "10/13/2026",
      "01/01/0026",
      "ab/cd/efgh",
    ])
      expect(parseTemporalInput(bad, ptDate)).toBeNull();
    expect(parseTemporalInput("13/2026", ptMonth)).toBeNull();
  });

  it("accepts the leap day only in a leap year", () => {
    expect(parseTemporalInput("29/02/2024", ptDate)).toBe("2024-02-29");
    expect(parseTemporalInput("29/02/2100", ptDate)).toBeNull();
    expect(parseTemporalInput("02/29/2024", enDate)).toBe("2024-02-29");
  });

  it("accepts a pasted ISO value", () => {
    expect(parseTemporalInput("2026-11-03", ptDate)).toBe("2026-11-03");
    expect(parseTemporalInput("2026-11", ptMonth)).toBe("2026-11");
  });

  it("completes a two-digit year only when asked", () => {
    expect(parseTemporalInput("03/11/26", ptDate)).toBeNull();
    expect(
      parseTemporalInput("03/11/26", ptDate, { allowShortYear: true }),
    ).toBe("2026-11-03");
  });

  it("writes ISO values back in the locale's order", () => {
    expect(formatTemporalValue("2026-11-03", ptDate)).toBe("03/11/2026");
    expect(formatTemporalValue("2026-11-03", enDate)).toBe("11/03/2026");
    expect(formatTemporalValue("2026-11", ptMonth)).toBe("11/2026");
    expect(formatTemporalValue("", ptDate)).toBe("");
    expect(formatTemporalValue("2026-02-30", ptDate)).toBe("");
  });
});

describe("time zones", () => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
    vi.useRealTimers();
  });

  // Sydney is ahead of UTC and Honolulu behind it: a trip through UTC would move the day in one.
  it.each(["America/Sao_Paulo", "Pacific/Honolulu", "Australia/Sydney", "UTC"])(
    "never moves the day in %s",
    (zone) => {
      process.env.TZ = zone;
      expect(temporalPattern("pt-BR", "date").order[0]).toBe("day");
      expect(parseTemporalInput("01/01/2026", ptDate)).toBe("2026-01-01");
      expect(formatTemporalValue("2026-01-01", ptDate)).toBe("01/01/2026");
      expect(formatIsoDate(parseIsoDate("2026-12-31")!)).toBe("2026-12-31");
      expect(addDays({ year: 2026, month: 2, day: 28 }, 1).day).toBe(1);
      expect(monthGrid(2026, 11, 0)[0]!.day).toBe(1);
    },
  );

  it("reads today from the device calendar, at the edges of the day", () => {
    process.env.TZ = "America/Sao_Paulo";
    expect(todayParts(new Date(2026, 10, 3, 23, 59, 59))).toEqual({
      year: 2026,
      month: 11,
      day: 3,
    });
    expect(todayParts(new Date(2026, 10, 3, 0, 0, 1))).toEqual({
      year: 2026,
      month: 11,
      day: 3,
    });
  });
});

describe("limits and typed input", () => {
  it("leaves a date inside the limits as it is", () => {
    const date = { year: 2026, month: 11, day: 3 };
    expect(clampIsoDate(date, "2026-11-01", "2026-11-30")).toEqual(date);
  });

  it("refuses a day or month typed with more than two digits", () => {
    expect(parseTemporalInput("003/11/2026", ptDate)).toBeNull();
    expect(parseTemporalInput("011/2026", ptMonth)).toBeNull();
  });
});
