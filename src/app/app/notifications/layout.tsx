import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { NotificationTabs } from "@/modules/notifications/components/notification-tabs";
import Center from "./loading";
import Preferences from "./preferences/loading";

/** The strip stays while its pages change; each one also has what a finger shows of it coming in. */
export default function NotificationsLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AreaPreviews
      value={{
        "/app/notifications": <Center />,
        "/app/notifications/preferences": <Preferences />,
      }}
    >
      <NotificationTabs />
      {children}
    </AreaPreviews>
  );
}
