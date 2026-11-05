import { getTranslations } from "next-intl/server";
import { Inbox, SlidersHorizontal } from "lucide-react";
import { SegmentedNav } from "@/components/ui/segmented-nav";

export async function NotificationTabs({
  current,
}: {
  current: "center" | "preferences";
}) {
  const t = await getTranslations("Notifications");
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
