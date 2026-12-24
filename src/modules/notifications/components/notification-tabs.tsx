"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";

export function NotificationTabs() {
  const pathname = usePathname();
  const t = useTranslations("Notifications");
  return (
    <AreaNav
      label={t("sections")}
      items={[
        {
          href: "/app/notifications",
          label: t("tabCenter"),
          current: pathname === "/app/notifications",
        },
        {
          href: "/app/notifications/preferences",
          label: t("tabPreferences"),
          current: pathname === "/app/notifications/preferences",
        },
      ]}
    />
  );
}
