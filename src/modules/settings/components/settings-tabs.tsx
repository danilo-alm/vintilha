import { useTranslations } from "next-intl";
import { SegmentedNav } from "@/components/ui/segmented-nav";

export function SettingsTabs({ current }: { current: "general" | "api" }) {
  const t = useTranslations("Settings");
  return (
    <SegmentedNav
      label={t("title")}
      variant="tabs"
      className="mb-4"
      items={[
        {
          href: "/app/settings",
          label: t("tab_general"),
          current: current === "general",
        },
        {
          href: "/app/settings/api",
          label: t("tab_api"),
          current: current === "api",
        },
      ]}
    />
  );
}
