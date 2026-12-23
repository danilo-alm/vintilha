import type { ReactNode } from "react";
import { AreaPreviews } from "@/components/ui/area-swipe";
import Center from "./loading";
import Preferences from "./preferences/loading";

/** What each page of the area shows while a finger brings it in. */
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
      {children}
    </AreaPreviews>
  );
}
