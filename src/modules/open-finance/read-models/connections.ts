import { findInstitution } from "@/modules/institutions/catalog";
import { institutionNamed } from "@/modules/institutions/suggestions";
import {
  addMonthsClamped,
  daysBetween,
} from "@/modules/planning/domain/calendar";
import type {
  ConsentStatus,
  FinanceConnection,
  FinanceResource,
  FinanceResult,
} from "../ports";

/** The day it is and the day of an instant, both in Brazil: the rules here read no clock. */
export interface Calendar {
  today: string;
  dayOf: (instant: string) => string;
}

/** The bank of the catalog behind a connection; null when it is one outside it. */
export const bankOf = ({
  institutionId,
  institutionName,
}: Pick<FinanceConnection, "institutionId" | "institutionName">) =>
  findInstitution(institutionId) ?? institutionNamed(institutionName);

/** Newest first; the page shows a few and counts those of today. */
const keptReadings = 20;

export interface Reading {
  at: string;
  entries: number;
  review: number;
  failed: number;
  failedNames?: string[];
}
export interface ConnectionLink {
  kind: FinanceResource["kind"];
  localId: string;
  /** Positions that share one investment account. */
  count: number;
}
/** What a screen may know about a connection: no value, and only the end of its identifier. */
export interface ConnectionView {
  id: string;
  /** Enough to tell which identifier it is, next to the ones on Pluggy. */
  itemHint: string;
  institutionName: string;
  /** The bank of the catalog, for its logo; null when the name states none. */
  catalogId: string | null;
  status: ConsentStatus;
  partial: boolean;
  awaitingResources: boolean;
  acceptedAt: string;
  confirmedAt: string | null;
  lastConsultedAt: string | null;
  nextSyncAt: string | null;
  lastResult: FinanceResult | null;
  /** First day of data, when the bank sent dated movements. */
  since: string | null;
  links: ConnectionLink[];
  readings: Reading[];
}
export interface ConnectionsView {
  /** The person's own Pluggy keys: only how the Client ID ends, and when they stopped working. */
  keys: { hint: string; refusedAt: string | null } | null;
  /** This installation takes only Pluggy's test banks (D-50). */
  testOnly: boolean;
  connections: ConnectionView[];
}
/** What the state of a bank depends on besides itself. */
export type KeyedView = Pick<ConnectionsView, "connections" | "keys">;
/** Nothing is read without keys that Pluggy accepts. */
export const canRead = ({ keys }: Pick<ConnectionsView, "keys">) =>
  !!keys && !keys.refusedAt;

/** The earliest day ever told by the bank, with what a new answer brings. */
export function firstDay(
  { since, preview }: Pick<FinanceConnection, "since" | "preview">,
  resources: readonly FinanceResource[] = [],
): string | null {
  const dates = [...(preview?.resources ?? []), ...resources]
    .filter((resource) => resource.currency === "BRL")
    .flatMap((resource) => resource.transactions.map(({ date }) => date))
    // A bank may leave the date out, and that says nothing about how far back the data goes.
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/u.test(date));
  return [...(since ? [since] : []), ...dates].reduce<string | null>(
    (first, date) => (first && first <= date ? first : date),
    null,
  );
}

function linksOf(selections: FinanceConnection["selections"]) {
  const links = new Map<string, ConnectionLink>();
  for (const { kind, localId } of selections) {
    const link = links.get(`${kind}:${localId}`);
    if (link) link.count += 1;
    else links.set(`${kind}:${localId}`, { kind, localId, count: 1 });
  }
  return [...links.values()];
}

export const connectionView = (
  connection: FinanceConnection,
): ConnectionView => ({
  id: connection.id,
  itemHint: connection.externalId.slice(-4),
  institutionName: connection.institutionName,
  catalogId: bankOf(connection)?.id ?? null,
  status: connection.status,
  partial: connection.partial,
  awaitingResources: connection.awaitingResources,
  acceptedAt: connection.acceptedAt,
  confirmedAt: connection.confirmedAt,
  lastConsultedAt: connection.lastConsultedAt,
  nextSyncAt: connection.nextSyncAt,
  lastResult: connection.lastResult,
  since: firstDay(connection),
  // While a bank is brought in again, what it brought before is still what came from it.
  links: linksOf(
    connection.selections.length
      ? connection.selections
      : (connection.earlier ?? []),
  ),
  readings: connection.runs
    .slice(-keptReadings)
    .reverse()
    .map(({ at, result, entries }) => ({
      at,
      entries: entries ?? result.created,
      review: result.review,
      failed: result.failed,
      ...(result.failedNames && { failedNames: result.failedNames }),
    })),
});

/** Whole days since the last answer of the bank; null when there was none. */
export const daysBehind = (
  { lastConsultedAt }: Pick<ConnectionView, "lastConsultedAt">,
  { today, dayOf }: Calendar,
) =>
  lastConsultedAt
    ? Math.max(0, daysBetween(dayOf(lastConsultedAt), today))
    : null;

export type ConnectionState =
  | "current"
  | "reading"
  | "stopped"
  | "authorise"
  | "incomplete"
  | "import"
  | "disconnected";

/** A whole day without an answer is a stop: the worker asks every three hours. */
const tolerated = 1;

/** The bank waits for the person at Pluggy, whatever was already read from it. */
export const asksPerson = ({ status }: Pick<ConnectionView, "status">) =>
  status === "pending" || status === "expired";

export function connectionState(
  connection: ConnectionView,
  calendar: Calendar,
  readable = true,
): ConnectionState {
  const { status, confirmedAt, lastResult } = connection;
  if (status === "revoked") return "disconnected";
  if (!confirmedAt)
    return asksPerson(connection)
      ? "authorise"
      : connection.awaitingResources
        ? "reading"
        : "import";
  if (
    !readable ||
    asksPerson(connection) ||
    (daysBehind(connection, calendar) ?? 0) > tolerated
  )
    return "stopped";
  if (connection.partial || lastResult?.failed) return "incomplete";
  return connection.awaitingResources ? "reading" : "current";
}

/**
 * What the person can do next. `connect` brings back a bank that was disconnected, `resume` brings
 * the data in for the first time, `update` reads a bank again. Without keys there is nothing to do
 * with one bank alone.
 */
export type ConnectionStep = "connect" | "resume" | "update";
export function nextStep(
  { status, confirmedAt }: ConnectionView,
  readable = true,
): ConnectionStep | null {
  if (!readable) return null;
  if (status === "revoked") return "connect";
  return confirmedAt ? "update" : "resume";
}

const attention: Record<ConnectionState, number> = {
  stopped: 0,
  authorise: 0,
  import: 0,
  incomplete: 1,
  reading: 2,
  current: 3,
  disconnected: 4,
};
/** States whose action stands on the card itself. */
const urgent = new Set<ConnectionState>(["stopped", "authorise", "import"]);

/** Percent of the way from the first to the last day of the axis. */
const placeOn = (start: string, end: string, day: string) => {
  const span = daysBetween(start, end);
  const place = span <= 0 ? 1 : daysBetween(start, day) / span;
  return Math.round(Math.min(1, Math.max(0, place)) * 10000) / 100;
};

export interface Coverage {
  from: number;
  to: number;
  /** The way from the last answer to today is missing. */
  stopped: boolean;
}

export interface ConnectionItem {
  connection: ConnectionView;
  state: ConnectionState;
  step: ConnectionStep | null;
  /** The step belongs on the card, and not only on the page of the bank. */
  urgent: boolean;
  behind: number | null;
  /** Movements that came in today. */
  entriesToday: number;
  counts: Record<FinanceResource["kind"], number>;
  since: string | null;
}

export function connectionItem(
  connection: ConnectionView,
  calendar: Calendar,
  readable = true,
): ConnectionItem {
  const { today, dayOf } = calendar;
  const state = connectionState(connection, calendar, readable);
  const counts = { account: 0, card: 0, investment: 0 };
  for (const { kind, count } of connection.links) counts[kind] += count;
  const start = connection.confirmedAt ?? connection.lastConsultedAt;
  return {
    connection,
    state,
    step: nextStep(connection, readable),
    urgent: urgent.has(state),
    behind: daysBehind(connection, calendar),
    entriesToday: connection.readings
      .filter(({ at }) => dayOf(at) === today)
      .reduce((sum, { entries }) => sum + entries, 0),
    counts,
    since: connection.since ?? (start && dayOf(start)),
  };
}

const coverageOf = (
  { connection, state, since }: ConnectionItem,
  start: string,
  { today, dayOf }: Calendar,
): Coverage | null => {
  if (!connection.lastConsultedAt || !since || !connection.links.length)
    return null;
  const last = dayOf(connection.lastConsultedAt);
  const stopped = state !== "current" && state !== "incomplete";
  return {
    from: placeOn(start, today, since < start ? start : since),
    to: placeOn(start, today, last),
    stopped: stopped && last < today,
  };
};

/** The bank on its own page: the axis is the whole history that came from it. */
export const connectionDetail = (
  view: KeyedView,
  id: string,
  calendar: Calendar,
) => {
  const connection = view.connections.find((item) => item.id === id);
  if (!connection) return null;
  const item = connectionItem(connection, calendar, canRead(view));
  return {
    ...item,
    coverage: item.since ? coverageOf(item, item.since, calendar) : null,
  };
};

/** How far back the common axis of the list goes. */
const axisMonths = 12;

/** Every bank on the same axis, those that need the person first. */
export function connectionsPage(view: KeyedView, calendar: Calendar) {
  const { today } = calendar;
  const start = addMonthsClamped(today, -axisMonths);
  const items = view.connections
    .map((connection) => connectionItem(connection, calendar, canRead(view)))
    .sort((a, b) => attention[a.state] - attention[b.state]);
  const lines = items.flatMap((item) => {
    const coverage =
      item.state === "disconnected" ? null : coverageOf(item, start, calendar);
    return coverage ? [{ ...item, coverage }] : [];
  });
  const late = lines
    .filter(({ state }) => state === "stopped")
    .sort((a, b) => (b.behind ?? 0) - (a.behind ?? 0));
  const months = Array.from({ length: axisMonths / 2 }, (_, index) => {
    const day = `${addMonthsClamped(`${today.slice(0, 7)}-01`, index * 2 + 1 - axisMonths, 1).slice(0, 7)}-01`;
    return { month: day.slice(0, 7), at: placeOn(start, today, day) };
  })
    // The first and the last ones would run into the edge and into "today".
    .filter(({ at }) => at > 1 && at < 92);
  return {
    items,
    lines,
    current: lines.filter(({ state }) => state === "current").length,
    /** The one that has been stopped for longest. */
    late: late[0] ?? null,
    months,
  };
}
