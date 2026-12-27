import {
  addMonthsClamped,
  daysBetween,
} from "@/modules/planning/domain/calendar";
import type {
  ConsentStatus,
  FinanceConnection,
  FinanceInstitution,
  FinanceProduct,
  FinanceResource,
  FinanceResult,
} from "../ports";

/** The day it is and the day of an instant, both in Brazil: the rules here read no clock. */
export interface Calendar {
  today: string;
  dayOf: (instant: string) => string;
}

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
/** What a screen may know about a connection: no value, no consent reference. */
export interface ConnectionView {
  id: string;
  institutionId: string;
  institutionName: string;
  /** The bank of the catalog, for its logo; null when the name states none. */
  catalogId: string | null;
  status: ConsentStatus;
  products: FinanceProduct[];
  partial: boolean;
  awaitingResources: boolean;
  revokePending: boolean;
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
  configured: boolean;
  mode: "sandbox" | "production";
  /** `linked`: the banks were authorized at the provider, so no CPF or bank screen is involved. */
  linkage: "consent" | "linked";
  institutions: FinanceInstitution[];
  connections: ConnectionView[];
}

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
  catalogId: string | null,
): ConnectionView => ({
  id: connection.id,
  institutionId: connection.institutionId,
  institutionName: connection.institutionName,
  catalogId,
  status: connection.status,
  products: connection.products,
  partial: connection.partial,
  awaitingResources: connection.awaitingResources,
  revokePending: connection.revokePending,
  acceptedAt: connection.acceptedAt,
  confirmedAt: connection.confirmedAt,
  lastConsultedAt: connection.lastConsultedAt,
  nextSyncAt: connection.nextSyncAt,
  lastResult: connection.lastResult,
  since: firstDay(connection),
  // While a bank is authorized again, what it brought before is still what came from it.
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
  | "refused"
  | "incomplete"
  | "import"
  | "disconnecting"
  | "disconnected";

/** A whole day without an answer is a stop: the worker asks every three hours. */
const tolerated = 1;

export function connectionState(
  connection: ConnectionView,
  calendar: Calendar,
): ConnectionState {
  const { status, confirmedAt, lastResult } = connection;
  if (connection.revokePending) return "disconnecting";
  if (status === "revoked") return "disconnected";
  if (status === "pending") return "authorise";
  if (status === "rejected") return "refused";
  if (status === "expired") return "stopped";
  if (!confirmedAt) return connection.awaitingResources ? "reading" : "import";
  if ((daysBehind(connection, calendar) ?? 0) > tolerated) return "stopped";
  if (connection.partial || lastResult?.failed) return "incomplete";
  return connection.awaitingResources ? "reading" : "current";
}

/**
 * What the person can do next. `connect` asks for a new authorization, `resume` looks at one already
 * asked for and brings the data in, `update` reads a bank that was already confirmed.
 */
export type ConnectionStep = "connect" | "resume" | "update";
export function nextStep(
  connection: ConnectionView,
  linkage: ConnectionsView["linkage"],
): ConnectionStep | null {
  const { status, confirmedAt } = connection;
  if (connection.revokePending) return null;
  if (status === "revoked" || status === "rejected") return "connect";
  if (status === "expired" && linkage === "consent") return "connect";
  return confirmedAt ? "update" : "resume";
}

const attention: Record<ConnectionState, number> = {
  stopped: 0,
  refused: 0,
  authorise: 0,
  import: 0,
  incomplete: 1,
  reading: 2,
  disconnecting: 2,
  current: 3,
  disconnected: 4,
};
/** States whose action stands on the card itself. */
const urgent = new Set<ConnectionState>([
  "stopped",
  "refused",
  "authorise",
  "import",
]);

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
  linkage: ConnectionsView["linkage"],
  calendar: Calendar,
): ConnectionItem {
  const { today, dayOf } = calendar;
  const state = connectionState(connection, calendar);
  const counts = { account: 0, card: 0, investment: 0 };
  for (const { kind, count } of connection.links) counts[kind] += count;
  const start = connection.confirmedAt ?? connection.lastConsultedAt;
  return {
    connection,
    state,
    step: nextStep(connection, linkage),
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
  view: Pick<ConnectionsView, "connections" | "linkage">,
  id: string,
  calendar: Calendar,
) => {
  const connection = view.connections.find((item) => item.id === id);
  if (!connection) return null;
  const item = connectionItem(connection, view.linkage, calendar);
  return {
    ...item,
    coverage: item.since ? coverageOf(item, item.since, calendar) : null,
  };
};

/** How far back the common axis of the list goes. */
const axisMonths = 12;

/** Every bank on the same axis, those that need the person first. */
export function connectionsPage(
  view: Pick<ConnectionsView, "connections" | "linkage">,
  calendar: Calendar,
) {
  const { today } = calendar;
  const start = addMonthsClamped(today, -axisMonths);
  const items = view.connections
    .map((connection) => connectionItem(connection, view.linkage, calendar))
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
