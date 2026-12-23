"use client";

import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";

export function NotificationTabs({
  current,
}: {
  current: "center" | "preferences";
}) {
  const t = useTranslations("Notifications");
  return (
    <AreaNav
      label={t("sections")}
      items={[
        {
          href: "/app/notifications",
          label: t("tabCenter"),
          current: current === "center",
        },
        {
          href: "/app/notifications/preferences",
          label: t("tabPreferences"),
          current: current === "preferences",
        },
      ]}
    />
  );
}
