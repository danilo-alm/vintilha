/** Civil dates as YYYY-MM-DD strings. No time zone is involved: a day is a day. */
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const text = (date: Date) => date.toISOString().slice(0, 10);
export function addDays(day: string, amount: number) {
  const date = utc(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return text(date);
}
export function weekday(day: string) {
  return utc(day).getUTCDay();
}
export function daysBetween(from: string, to: string) {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}
export function daysInMonthOf(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
export function addMonthsClamped(
  day: string,
  months: number,
  anchorDay?: number,
) {
  const [year, month, current] = day.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  const d = Math.min(anchorDay ?? current, daysInMonthOf(y, m));
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
/** Gregorian Easter (Meeus/Jones/Butcher algorithm). */
export function easter(year: number) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const dayOfMonth = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(dayOfMonth).padStart(2, "0")}`;
}
/**
 * Days when Brazilian banks do not settle: national holidays plus Carnival Monday/Tuesday.
 * State and municipal holidays are not modelled, so a business day here is a best estimate.
 */
export type BankHoliday =
  | "newYear"
  | "carnival"
  | "goodFriday"
  | "tiradentes"
  | "labour"
  | "corpusChristi"
  | "independence"
  | "aparecida"
  | "allSouls"
  | "republic"
  | "blackAwareness"
  | "christmas";
function namedHolidays(year: number) {
  const easterDay = easter(year);
  return new Map<string, BankHoliday>([
    [`${year}-01-01`, "newYear"],
    [addDays(easterDay, -48), "carnival"],
    [addDays(easterDay, -47), "carnival"],
    [addDays(easterDay, -2), "goodFriday"],
    [`${year}-04-21`, "tiradentes"],
    [`${year}-05-01`, "labour"],
    [addDays(easterDay, 60), "corpusChristi"],
    [`${year}-09-07`, "independence"],
    [`${year}-10-12`, "aparecida"],
    [`${year}-11-02`, "allSouls"],
    [`${year}-11-15`, "republic"],
    ...(year >= 2024
      ? [[`${year}-11-20`, "blackAwareness"] as [string, BankHoliday]]
      : []),
    [`${year}-12-25`, "christmas"],
  ]);
}
export function bankHolidays(year: number) {
  return new Set(namedHolidays(year).keys());
}
/** Which national bank holiday a day is, or null. */
export function bankHoliday(day: string) {
  return namedHolidays(Number(day.slice(0, 4))).get(day) ?? null;
}
export function isBusinessDay(day: string) {
  const w = weekday(day);
  return w !== 0 && w !== 6 && !bankHolidays(Number(day.slice(0, 4))).has(day);
}
export function nextBusinessDay(day: string) {
  let current = day;
  while (!isBusinessDay(current)) current = addDays(current, 1);
  return current;
}

/**
 * The period a report or indicator is compared with. Starting on the first day of a month, it is the
 * same number of months before: the same days while the last month runs, whole once it is complete.
 * Any other period is compared with the same number of days right before it.
 */
export function previousPeriod(from: string, to: string) {
  if (!from.endsWith("-01")) {
    const end = addDays(from, -1);
    return { from: addDays(end, -daysBetween(from, to)), to: end };
  }
  const index = (value: string) =>
    Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7)) - 1;
  const months = index(to) - index(from) + 1;
  const shift = (month: number, day: number) => {
    const year = Math.floor(month / 12);
    const number = (month % 12) + 1;
    const last = daysInMonthOf(year, number);
    return `${year}-${String(number).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
  };
  const complete = addDays(to, 1).endsWith("-01");
  return {
    from: shift(index(from) - months, 1),
    to: shift(index(to) - months, complete ? 31 : Number(to.slice(8, 10))),
  };
}
