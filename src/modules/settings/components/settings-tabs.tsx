import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";

export function SettingsTabs({ current }: { current: "general" | "api" }) {
  const t = useTranslations("Settings");
  return (
    <AreaNav
      label={t("title")}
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
