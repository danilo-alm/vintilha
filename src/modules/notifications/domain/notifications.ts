import { Money, normalized } from "@/modules/transactions/domain/ledger";

export const notificationTypes = [
  "due-soon",
  "budget",
  "projected-shortfall",
  "suspicious-charge",
  "review-pending",
  "import-incomplete",
  "balance-difference",
  "report-pdf-ready",
] as const;
export type NotificationType = (typeof notificationTypes)[number];
/** Never holds an amount, so previews reveal nothing even with values hidden (RF-15). */
export interface NotificationEvent {
  key: string;
  type: NotificationType;
  /** Changes only when the problem changes: same signature means no new alert. */
  signature: string;
  severity: "info" | "warning";
  params: Record<string, string | number>;
  href: string;
}
export interface Notification extends NotificationEvent {
  id: string;
  version: number;
  firstSeenAt: string;
  lastSeenAt: string;
  /** When this alert may surface, after frequency and quiet hours. */
  surfaceAt: string;
  occurrences: number;
  readAt: string | null;
  resolvedAt: string | null;
}
export interface TypePreference {
  enabled: boolean;
  frequency: "immediate" | "daily" | "weekly";
}
export interface NotificationPreferences {
  id: string;
  version: number;
  types: Record<NotificationType, TypePreference>;
  /** Hour of the day (0-23) at which grouped alerts appear. */
  digestHour: number;
  /** 0 is Sunday. */
  digestWeekday: number;
  quietStart: number | null;
  quietEnd: number | null;
  mutedUntil: string | null;
  dueSoonDays: number;
}
export function defaultPreferences(id: string): NotificationPreferences {
  return {
    id,
    version: 0,
    types: Object.fromEntries(
      notificationTypes.map((type) => [
        type,
        { enabled: true, frequency: "immediate" },
      ]),
    ) as Record<NotificationType, TypePreference>,
    digestHour: 8,
    digestWeekday: 1,
    quietStart: null,
    quietEnd: null,
    mutedUntil: null,
    dueSoonDays: 5,
  };
}
/** Hours in UTC-3, the same civil day the rest of the application uses. */
function atHour(now: string, hour: number, plusDays = 0) {
  const day = new Date(`${now.slice(0, 10)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + plusDays);
  day.setUTCHours(hour + 3, 0, 0, 0);
  return day.toISOString();
}
const localHour = (now: string) => (new Date(now).getUTCHours() + 21) % 24;
/** When a new alert of this type should appear. */
export function surfaceTime(
  type: NotificationType,
  now: string,
  preferences: NotificationPreferences,
) {
  const frequency = preferences.types[type]?.frequency ?? "immediate";
  let at = now;
  if (frequency === "daily") {
    const today = atHour(now, preferences.digestHour);
    at = today >= now ? today : atHour(now, preferences.digestHour, 1);
  } else if (frequency === "weekly") {
    const weekday = new Date(`${now.slice(0, 10)}T00:00:00Z`).getUTCDay();
    const ahead = (preferences.digestWeekday - weekday + 7) % 7;
    const candidate = atHour(now, preferences.digestHour, ahead);
    at =
      candidate >= now
        ? candidate
        : atHour(now, preferences.digestHour, ahead + 7);
  }
  const { quietStart: start, quietEnd: end } = preferences;
  if (start !== null && end !== null && start !== end) {
    const hour = localHour(at);
    const inside =
      start < end ? hour >= start && hour < end : hour >= start || hour < end;
    if (inside) {
      const next = atHour(at, end);
      at = next >= at ? next : atHour(at, end, 1);
    }
  }
  return at;
}
/**
 * Merges the current events with what is stored: an unchanged problem generates no new alert, a
 * changed one reappears as unread, and one that went away is marked resolved.
 */
export function mergeNotifications(
  stored: Notification[],
  events: readonly NotificationEvent[],
  preferences: NotificationPreferences,
  now: string,
  id: () => string,
) {
  const current = new Map(events.map((event) => [event.key, event]));
  for (const item of stored) {
    if (!current.has(item.key) && !item.resolvedAt) item.resolvedAt = now;
  }
  for (const event of events) {
    if (!preferences.types[event.type]?.enabled) continue;
    const previous = stored.find((item) => item.key === event.key);
    if (!previous) {
      stored.push({
        ...event,
        id: id(),
        version: 0,
        firstSeenAt: now,
        lastSeenAt: now,
        surfaceAt: surfaceTime(event.type, now, preferences),
        occurrences: 1,
        readAt: null,
        resolvedAt: null,
      });
      continue;
    }
    const changed =
      previous.signature !== event.signature || previous.resolvedAt !== null;
    Object.assign(previous, {
      params: event.params,
      href: event.href,
      severity: event.severity,
      signature: event.signature,
      resolvedAt: null,
    });
    if (changed) {
      previous.lastSeenAt = now;
      previous.occurrences += 1;
      previous.readAt = null;
      previous.surfaceAt = surfaceTime(event.type, now, preferences);
    }
  }
  return stored;
}
export function visibleNotifications(
  stored: readonly Notification[],
  preferences: NotificationPreferences,
  now: string,
) {
  const muted = !!preferences.mutedUntil && preferences.mutedUntil > now;
  return stored
    .filter(
      (item) =>
        !item.resolvedAt &&
        item.surfaceAt <= now &&
        (item.type !== "report-pdf-ready" ||
          String(item.params.expiresAt) > now) &&
        preferences.types[item.type]?.enabled &&
        !muted,
    )
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}
/**
 * A value far above this establishment's own history. It is a hypothesis to review, never a
 * conclusion of fraud; a statistical pattern alone cannot prove anything about the charge.
 */
export function suspiciousCharges(
  entries: readonly {
    id: string;
    kind: string;
    status: string;
    date: string;
    amount: string;
    description: string;
    payee: string;
    cardPayment?: unknown;
  }[],
  since: string,
) {
  const expenses = entries.filter(
    (e) => e.kind === "expense" && e.status === "posted" && !e.cardPayment,
  );
  const byMerchant = new Map<string, typeof expenses>();
  for (const entry of expenses) {
    const key = normalized(entry.payee || entry.description);
    byMerchant.set(key, [...(byMerchant.get(key) ?? []), entry]);
  }
  const out: { entryId: string; merchant: string; date: string }[] = [];
  for (const group of byMerchant.values()) {
    for (const entry of group) {
      if (entry.date < since) continue;
      const earlier = group
        .filter((other) => other.date < entry.date)
        .map((other) => new Money(other.amount))
        .sort((a, b) => a.comparedTo(b));
      if (earlier.length < 4) continue;
      const median = earlier[Math.floor(earlier.length / 2)]!;
      if (median.gt(0) && new Money(entry.amount).gt(median.times(3)))
        out.push({
          entryId: entry.id,
          merchant: entry.payee || entry.description,
          date: entry.date,
        });
    }
  }
  return out;
}

/** Notifications and preferences, as stored and synced. */
export interface NotificationsState {
  notifications: Notification[];
  preferences: NotificationPreferences[];
}
