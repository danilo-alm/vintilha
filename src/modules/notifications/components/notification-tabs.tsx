"use client";

import { useTranslations } from "next-intl";
import { Inbox, SlidersHorizontal } from "lucide-react";
import { SegmentedNav } from "@/components/ui/segmented-nav";

export function NotificationTabs({
  current,
}: {
  current: "center" | "preferences";
}) {
  const t = useTranslations("Notifications");
  return (
    <SegmentedNav
      className="mb-4"
      variant="tabs"
      label={t("sections")}
      items={[
        {
          href: "/app/notifications",
          label: t("tabCenter"),
          current: current === "center",
          icon: Inbox,
        },
        {
          href: "/app/notifications/preferences",
          label: t("tabPreferences"),
          current: current === "preferences",
          icon: SlidersHorizontal,
        },
      ]}
    />
  );
}
