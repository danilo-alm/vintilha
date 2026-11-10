import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import {
  defaultPreferences,
  mergeNotifications,
  notificationTypes,
  suspiciousCharges,
  visibleNotifications,
  type Notification,
  type NotificationEvent,
  type NotificationPreferences,
} from "../domain/notifications";
import type { Planning } from "@/modules/planning/application/planning";
import type { Review } from "@/modules/review/application/review";
import { addDays } from "@/modules/planning/domain/calendar";
import { Money } from "@/modules/transactions/domain/ledger";

const hour = z.number().int().min(0).max(23);
const preferencesSchema = z
  .object({
    version: z.number().int().min(0),
    types: z
      .partialRecord(
        z.enum(notificationTypes),
        z
          .object({
            enabled: z.boolean(),
            frequency: z.enum(["immediate", "daily", "weekly"]),
          })
          .strict(),
      )
      .refine((types) =>
        notificationTypes.every(
          (type) => type === "report-pdf-ready" || types[type] !== undefined,
        ),
      ),
    digestHour: hour,
    digestWeekday: z.number().int().min(0).max(6),
    quietStart: hour.nullable(),
    quietEnd: hour.nullable(),
    mutedUntil: z.string().datetime().nullable(),
    dueSoonDays: z.number().int().min(1).max(30),
  })
  .strict();

export interface NotificationsState {
  notifications: Notification[];
  preferences: NotificationPreferences[];
}
export interface NotificationsRepository {
  read(context: AccessContext): Promise<NotificationsState>;
  change<T>(
    context: AccessContext,
    change: (state: NotificationsState) => T,
  ): Promise<T>;
}
export interface NotificationsRuntime {
  id(): string;
  now(): string;
  today(): string;
}
interface ReadyReportFile {
  id: string;
  reportId: string;
  locale: string;
  objectId: string;
  expiresAt: string;
}

/** In-app center backed by the worker's deterministic refresh. Reading never triggers writes. */
export class Notifications {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: NotificationsRepository,
    private readonly ledger: LedgerRepository,
    private readonly planning: Planning,
    private readonly review: Review,
    private readonly runtime: NotificationsRuntime,
    private readonly readyReportFiles: (
      context: AccessContext,
    ) => Promise<ReadyReportFile[]> = async () => [],
  ) {}
  private preferencesOf(state: NotificationsState) {
    const saved = state.preferences[0];
    if (!saved) return defaultPreferences(this.runtime.id());
    return {
      ...saved,
      types: {
        ...saved.types,
        "report-pdf-ready": saved.types["report-pdf-ready"] ?? {
          enabled: true,
          frequency: "immediate",
        },
      },
    } satisfies NotificationPreferences;
  }
  private async events(
    session: string | undefined,
    preferences: NotificationPreferences,
  ) {
    const today = this.runtime.today();
    const events: NotificationEvent[] = [];
    const agenda = await this.planning.agenda(session, {
      from: today,
      to: addDays(today, preferences.dueSoonDays),
    });
    for (const item of agenda.items) {
      if (
        item.kind !== "expense" ||
        (item.type !== "invoice-due" &&
          !(item.type === "occurrence" && item.status === "expected"))
      )
        continue;
      events.push({
        key: `due:${item.type}:${item.refId}:${item.date}`,
        type: "due-soon",
        signature: item.date,
        severity: "info",
        params: { name: item.title, date: item.date },
        href: "/app/planning/agenda",
      });
    }
    const budgets = await this.planning.budgets(session);
    for (const { budget, result } of budgets.items) {
      if (result.state === "ok") continue;
      events.push({
        key: `budget:${budget.id}:${budgets.month}`,
        type: "budget",
        signature: result.state,
        severity: result.state === "over" ? "warning" : "info",
        params: { name: budget.name, state: result.state },
        href: "/app/planning/budgets",
      });
    }
    const { projection } = await this.planning.projection(session, {
      until: addDays(today, 30),
    });
    if (new Money(projection.consolidated.projected ?? "0").isNegative())
      events.push({
        key: "shortfall",
        type: "projected-shortfall",
        signature: projection.until,
        severity: "warning",
        params: { date: projection.until },
        href: "/app/planning/projection",
      });
    const context = await this.access.authorize(session, "ledger:read");
    const { entries } = await this.ledger.readLedger(context);
    for (const item of suspiciousCharges(entries, addDays(today, -30)))
      events.push({
        key: `suspicious:${item.entryId}`,
        type: "suspicious-charge",
        signature: item.entryId,
        severity: "warning",
        params: { name: item.merchant, date: item.date },
        href: `/app/transactions/${item.entryId}`,
      });
    const queue = await this.review.counts(session);
    if (queue.total > 0)
      events.push({
        key: "review",
        type: "review-pending",
        // Grouped: one alert for the queue, reopened only when the number changes.
        signature: String(queue.total),
        severity: "info",
        params: { count: queue.total },
        href: "/app/review",
      });
    if (queue.byType["import-incomplete"] > 0)
      events.push({
        key: "imports",
        type: "import-incomplete",
        signature: String(queue.byType["import-incomplete"]),
        severity: "warning",
        params: { count: queue.byType["import-incomplete"] },
        href: "/app/imports",
      });
    if (queue.byType["balance-difference"] > 0)
      events.push({
        key: "balance-difference",
        type: "balance-difference",
        signature: String(queue.byType["balance-difference"]),
        severity: "warning",
        params: { count: queue.byType["balance-difference"] },
        href: "/app/review",
      });
    return events;
  }
  /** Recomputes alerts and returns what should be seen now. */
  async refresh(session: string | undefined) {
    const readContext = await this.access.authorize(
      session,
      "notifications:read",
    );
    const read = await this.repository.read(readContext);
    const events = await this.events(session, this.preferencesOf(read));
    for (const file of await this.readyReportFiles(readContext)) {
      events.push({
        key: `report-pdf:${file.id}`,
        type: "report-pdf-ready",
        signature: file.objectId,
        severity: "info",
        params: { expiresAt: file.expiresAt },
        href: `/app/reports/${file.reportId}?pdfLocale=${file.locale}`,
      });
    }
    const context = await this.access.authorize(session, "notifications:write");
    const now = this.runtime.now();
    return this.repository.change(context, (state) => {
      const preferences = this.preferencesOf(state);
      if (preferences.version !== this.preferencesOf(read).version)
        throw new ApplicationFailure("conflict");
      if (!state.preferences.length) state.preferences.push(preferences);
      mergeNotifications(
        state.notifications,
        events,
        preferences,
        now,
        this.runtime.id,
      );
      const items = visibleNotifications(state.notifications, preferences, now);
      return {
        items,
        unread: items.filter((item) => !item.readAt).length,
        preferences,
      };
    });
  }
  async center(session: string | undefined) {
    const context = await this.access.authorize(session, "notifications:read");
    const state = await this.repository.read(context);
    const preferences = this.preferencesOf(state);
    const items = visibleNotifications(
      state.notifications,
      preferences,
      this.runtime.now(),
    );
    return {
      items,
      unread: items.filter((item) => !item.readAt).length,
      preferences,
    };
  }
  /** Cheap count for the top bar: reads what is stored, without recomputing. */
  async unread(session: string | undefined) {
    const context = await this.access.authorize(session, "notifications:read");
    const state = await this.repository.read(context);
    const now = this.runtime.now();
    return visibleNotifications(
      state.notifications,
      this.preferencesOf(state),
      now,
    ).filter((item) => !item.readAt).length;
  }
  async markRead(session: string | undefined, ids: "all" | string[]) {
    const context = await this.access.authorize(session, "notifications:write");
    const now = this.runtime.now();
    return this.repository.change(context, (state) => {
      for (const item of state.notifications)
        if (!item.readAt && (ids === "all" || ids.includes(item.id)))
          item.readAt = now;
      return {
        ok: true,
        unread: visibleNotifications(
          state.notifications,
          this.preferencesOf(state),
          now,
        ).filter((item) => !item.readAt).length,
      };
    });
  }
  async savePreferences(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "notifications:write");
    const parsed = preferencesSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const { version, types, ...rest } = parsed.data;
    return this.repository.change(context, (state) => {
      const current = this.preferencesOf(state);
      if (state.preferences.length && current.version !== version)
        throw new ApplicationFailure("conflict");
      const next = {
        ...current,
        ...rest,
        types: { ...current.types, ...types },
      };
      state.preferences[0] = next;
      return next;
    });
  }
}
