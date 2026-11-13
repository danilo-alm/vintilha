import type { z } from "zod";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { CommandContext } from "@/modules/sync/contracts/command";
import type { preferencesSchema } from "../contracts/validation";
import {
  defaultPreferences,
  mergeNotifications,
  visibleNotifications,
  type NotificationEvent,
  type NotificationPreferences,
  type NotificationsState,
} from "../domain/notifications";

type NewId = Pick<CommandContext, "newId">;

/** The saved preferences, or the defaults; types added later start enabled. */
export function preferencesOf(
  state: NotificationsState,
  newId: () => string,
): NotificationPreferences {
  const saved = state.preferences[0];
  if (!saved) return defaultPreferences(newId());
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

const unreadOf = (
  state: NotificationsState,
  preferences: NotificationPreferences,
  now: string,
) => visibleNotifications(state.notifications, preferences, now);

/**
 * Merges the current events into the notifications. Preferences changed since the events were
 * computed are a conflict, so a notification never follows outdated choices.
 */
export function refreshNotifications(
  state: NotificationsState,
  input: { events: readonly NotificationEvent[]; expectedVersion: number },
  context: Pick<CommandContext, "now" | "newId">,
) {
  const preferences = preferencesOf(state, context.newId);
  if (preferences.version !== input.expectedVersion)
    throw new ApplicationFailure("conflict");
  if (!state.preferences.length) state.preferences.push(preferences);
  mergeNotifications(
    state.notifications,
    [...input.events],
    preferences,
    context.now,
    context.newId,
  );
  const items = unreadOf(state, preferences, context.now);
  return {
    items,
    unread: items.filter((item) => !item.readAt).length,
    preferences,
  };
}

export function markNotificationsRead(
  state: NotificationsState,
  input: { ids: "all" | readonly string[] },
  context: Pick<CommandContext, "now" | "newId">,
) {
  for (const item of state.notifications)
    if (!item.readAt && (input.ids === "all" || input.ids.includes(item.id)))
      item.readAt = context.now;
  return {
    ok: true,
    unread: unreadOf(
      state,
      preferencesOf(state, context.newId),
      context.now,
    ).filter((item) => !item.readAt).length,
  };
}

export function savePreferences(
  state: NotificationsState,
  input: z.infer<typeof preferencesSchema>,
  context: NewId,
) {
  const { version, types, ...rest } = input;
  const current = preferencesOf(state, context.newId);
  if (state.preferences.length && current.version !== version)
    throw new ApplicationFailure("conflict");
  const next = { ...current, ...rest, types: { ...current.types, ...types } };
  state.preferences[0] = next;
  return next;
}
