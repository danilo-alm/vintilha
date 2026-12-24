"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AreaNav } from "@/components/ui/area-nav";

export function SettingsTabs() {
  const pathname = usePathname();
  const t = useTranslations("Settings");
  return (
    <AreaNav
      label={t("title")}
      items={[
        {
          href: "/app/settings",
          label: t("tab_general"),
          current: pathname === "/app/settings",
        },
        {
          href: "/app/settings/api",
          label: t("tab_api"),
          current: pathname === "/app/settings/api",
        },
      ]}
    />
  );
}
