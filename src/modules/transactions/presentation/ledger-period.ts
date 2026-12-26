import { daysInMonth } from "@/modules/cards/domain/card";

/** Asks for every date when no other filter does; it belongs to the address, not to the filters. */
const everything = "period";

const boundsOf = (month: string) => ({
  from: `${month}-01`,
  to: `${month}-${String(daysInMonth(month)).padStart(2, "0")}`,
});

/**
 * The filters an address of the movements asks for. Without any, it is the current month; with
 * another filter and no date, or with `period=all`, every date counts.
 */
export function ledgerFilters(address: URLSearchParams, today: string) {
  const query = new URLSearchParams(address);
  const all = query.get(everything) === "all";
  query.delete(everything);
  const bare = !all && [...query].every(([, value]) => value === "");
  if (bare)
    for (const [key, value] of Object.entries(boundsOf(today.slice(0, 7))))
      query.set(key, value);
  return query;
}

/** The month that the dates cover from end to end; null when they are any other period. */
export function wholeMonth(from?: string | null, to?: string | null) {
  const month = from?.slice(0, 7);
  if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/u.test(month)) return null;
  const bounds = boundsOf(month);
  return bounds.from === from && bounds.to === to ? month : null;
}

/** The address of the movements for these filters. */
export function ledgerHref(query: URLSearchParams) {
  const suffix = query.toString();
  return `/app/transactions?${suffix || `${everything}=all`}`;
}

/** The same filters in another month. */
export function inMonth(query: URLSearchParams, month: string) {
  const next = new URLSearchParams(query);
  for (const [key, value] of Object.entries(boundsOf(month)))
    next.set(key, value);
  return next;
}

/** The same filters on every date. */
export function inEveryDate(query: URLSearchParams) {
  const next = new URLSearchParams(query);
  next.delete("from");
  next.delete("to");
  return next;
}
