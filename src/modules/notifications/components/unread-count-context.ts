"use client";

import { createContext, useContext } from "react";

export const NotificationUnreadCountContext = createContext<
  ((count: number | null) => void) | null
>(null);

export function useNotificationUnreadCount() {
  return useContext(NotificationUnreadCountContext);
}
