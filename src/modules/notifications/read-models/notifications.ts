import type { NotificationPreferences } from "../domain/notifications";
import {
  visibleNotifications,
  type NotificationsState,
} from "../domain/notifications";

/** The notification center: visible alerts under the person's preferences, and how many are unread. */
export function notificationCenter(
  state: Pick<NotificationsState, "notifications">,
  preferences: NotificationPreferences,
  now: string,
) {
  const items = visibleNotifications(state.notifications, preferences, now);
  return {
    items,
    unread: items.filter((item) => !item.readAt).length,
    preferences,
  };
}
