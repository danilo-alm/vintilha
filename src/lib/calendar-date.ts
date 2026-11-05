/**
 * Calendar arithmetic for form fields. Dates here are plain civil values (`YYYY-MM-DD`, `YYYY-MM`):
 * nothing goes through a `Date` in local time or UTC, so no time zone can shift a day. `Intl` is only
 * used for the order of the segments and, in the panels, for names.
 */
export type DateParts = { year: number; month: number; day: number };
export type MonthParts = { year: number; month: number };
export type TemporalSegment = "day" | "month" | "year";
export type TemporalMode = "date" | "month";
export type TemporalPattern = {
  order: readonly TemporalSegment[];
  separator: string;
};

const pad = (value: number, length = 2) => String(value).padStart(length, "0");
const segmentLength: Record<TemporalSegment, number> = {
  day: 2,
  month: 2,
  year: 4,
};
/** Earlier years are almost certainly typing mistakes, such as `0026`. */
const minimumYear = 1000;

export const isLeapYear = (year: number) =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export function daysInMonth(year: number, month: number) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar. */
export function toDayNumber({ year, month, day }: DateParts) {
  const shifted = month <= 2 ? year - 1 : year;
  const era = Math.floor(shifted / 400);
  const yearOfEra = shifted - era * 400;
  const dayOfYear =
    Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

export function fromDayNumber(value: number): DateParts {
  const shifted = value + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1460) +
      Math.floor(dayOfEra / 36524) -
      Math.floor(dayOfEra / 146096)) /
      365,
  );
  const dayOfYear =
    dayOfEra -
    (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
  const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
  return {
    year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0),
    month,
    day,
  };
}

/** 0 is Sunday. */
export const dayOfWeek = (date: DateParts) =>
  (((toDayNumber(date) + 4) % 7) + 7) % 7;

export const addDays = (date: DateParts, days: number) =>
  fromDayNumber(toDayNumber(date) + days);

/** Moves by whole months and keeps the day when it exists: 31 Jan + 1 month is 28 or 29 Feb. */
export function addMonths(date: DateParts, months: number): DateParts {
  const { year, month } = addMonthsToMonth(date, months);
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

export function addMonthsToMonth(
  value: MonthParts,
  months: number,
): MonthParts {
  const total = value.year * 12 + (value.month - 1) + months;
  return {
    year: Math.floor(total / 12),
    month: (((total % 12) + 12) % 12) + 1,
  };
}

export const formatIsoDate = ({ year, month, day }: DateParts) =>
  `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
export const formatIsoMonth = ({ year, month }: MonthParts) =>
  `${pad(year, 4)}-${pad(month)}`;

const validDate = (year: number, month: number, day: number) =>
  year >= minimumYear &&
  month >= 1 &&
  month <= 12 &&
  day >= 1 &&
  day <= daysInMonth(year, month);

export function parseIsoDate(value: string): DateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number) as [
    number,
    number,
    number,
  ];
  return validDate(year, month, day) ? { year, month, day } : null;
}

export function parseIsoMonth(value: string): MonthParts | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month] = match.slice(1).map(Number) as [number, number];
  return validDate(year, month, 1) ? { year, month } : null;
}

/** Zero-padded ISO values sort like the dates they represent. */
export const isBeforeMin = (value: string, min?: string) =>
  !!value && !!min && value < min;
export const isAfterMax = (value: string, max?: string) =>
  !!value && !!max && value > max;
export const isOutOfRange = (value: string, min?: string, max?: string) =>
  isBeforeMin(value, min) || isAfterMax(value, max);

/** Whether any day of the month can still be chosen. */
export const isMonthOutOfRange = (
  { year, month }: MonthParts,
  min?: string,
  max?: string,
) => {
  const value = formatIsoMonth({ year, month });
  return isOutOfRange(value, min?.slice(0, 7), max?.slice(0, 7));
};

/** Six full weeks, so the panel keeps its height from one month to the next. */
export function monthGrid(year: number, month: number, weekStart: number) {
  const first = { year, month, day: 1 };
  const lead = (dayOfWeek(first) - weekStart + 7) % 7;
  const start = toDayNumber(first) - lead;
  return Array.from({ length: 42 }, (_, index) => fromDayNumber(start + index));
}

export function clampIsoDate(date: DateParts, min?: string, max?: string) {
  const value = formatIsoDate(date);
  if (isBeforeMin(value, min)) return parseIsoDate(min!) ?? date;
  if (isAfterMax(value, max)) return parseIsoDate(max!) ?? date;
  return date;
}

/** The order and separator the locale writes dates with: `dd/mm/yyyy`, `mm/dd/yyyy`, `yyyy-mm-dd`... */
export function temporalPattern(
  locale: string,
  mode: TemporalMode,
): TemporalPattern {
  const parts = new Intl.DateTimeFormat(locale, {
    ...(mode === "date" ? { day: "2-digit" as const } : {}),
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
    calendar: "gregory",
    numberingSystem: "latn",
  }).formatToParts(new Date(Date.UTC(2026, 0, 2, 12)));
  const order = parts
    .map((part) => part.type)
    .filter(
      (type): type is TemporalSegment =>
        type === "day" || type === "month" || type === "year",
    );
  const separator =
    parts
      .find((part) => part.type === "literal")
      ?.value.trim()
      .slice(0, 1) || "/";
  return { order, separator };
}

export const temporalPlaceholder = (
  { order, separator }: TemporalPattern,
  tokens: Record<TemporalSegment, string>,
) => order.map((segment) => tokens[segment]).join(separator);

/**
 * Keeps digits and adds separators while typing. Skips ahead when a segment cannot continue: `5`
 * in the day becomes `05/` and so does `5/`. When deleting, nothing is padded and a trailing
 * separator goes away, otherwise backspace could never get past it.
 */
export function maskTemporalInput(
  raw: string,
  { order, separator }: TemporalPattern,
  { deleting = false }: { deleting?: boolean } = {},
) {
  let output = "";
  let index = 0;
  let current = "";
  const finish = (value: string) => {
    output += value;
    current = "";
    index += 1;
    if (index < order.length) output += separator;
  };
  for (const character of raw) {
    if (index >= order.length) break;
    const segment = order[index]!;
    if (/\d/.test(character)) {
      current += character;
      if (
        !deleting &&
        current.length === 1 &&
        segment !== "year" &&
        Number(character) > (segment === "day" ? 3 : 1)
      )
        current = `0${character}`;
      if (current.length === segmentLength[segment]) finish(current);
    } else if (current && segment !== "year") {
      finish(current.padStart(2, "0"));
    }
  }
  output += current;
  return deleting && output.endsWith(separator)
    ? output.slice(0, -separator.length)
    : output;
}

/** Reads what was typed into the ISO value, or null when it is incomplete or not a real date. */
export function parseTemporalInput(
  text: string,
  { order }: TemporalPattern,
  { allowShortYear = false }: { allowShortYear?: boolean } = {},
) {
  const value = text.trim();
  const hasDay = order.includes("day");
  const iso = hasDay ? parseIsoDate(value) : parseIsoMonth(value);
  if (iso) return value;
  if (/[^\d\s./-]/.test(value)) return null;
  const groups = value.match(/\d+/g);
  if (groups?.length !== order.length) return null;
  const read: Partial<Record<TemporalSegment, number>> = {};
  for (const [index, segment] of order.entries()) {
    const group = groups[index]!;
    if (segment === "year") {
      if (group.length === 4) read.year = Number(group);
      else if (allowShortYear && group.length === 2)
        read.year = 2000 + Number(group);
      else return null;
    } else {
      if (group.length > 2) return null;
      read[segment] = Number(group);
    }
  }
  const { year = 0, month = 0, day = 1 } = read;
  if (!validDate(year, month, day)) return null;
  return hasDay
    ? formatIsoDate({ year, month, day })
    : formatIsoMonth({ year, month });
}

/** The ISO value as the locale writes it; anything else shows as empty. */
export function formatTemporalValue(
  value: string,
  { order, separator }: TemporalPattern,
) {
  const hasDay = order.includes("day");
  const parts = hasDay ? parseIsoDate(value) : parseIsoMonth(value);
  if (!parts) return "";
  return order
    .map((segment) =>
      segment === "year"
        ? pad(parts.year, 4)
        : pad((parts as DateParts)[segment]),
    )
    .join(separator);
}

/** Today in the device's calendar. Read only on the client, when a panel opens. */
export function todayParts(now = new Date()): DateParts {
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

/** A noon instant to hand to `Intl` with `timeZone: "UTC"`, only for names of days and months. */
export const displayInstant = ({ year, month, day }: DateParts) =>
  new Date(Date.UTC(year, month - 1, day, 12));

/** 0 is Sunday. Falls back to Sunday, the first day in both shipped locales. */
export function firstDayOfWeek(locale: string) {
  try {
    const info = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number };
      weekInfo?: { firstDay: number };
    };
    const firstDay = (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay;
    return firstDay === undefined ? 0 : firstDay % 7;
  } catch {
    return 0;
  }
}
