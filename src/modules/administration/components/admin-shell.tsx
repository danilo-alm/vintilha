"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  KeyRound,
  LayoutDashboard,
  Mail,
  PlugZap,
  ScrollText,
  ServerCog,
  UsersRound,
} from "lucide-react";
import { FinancialPrivacyProvider } from "@/components/financial/privacy-provider";
import { AppShell } from "@/components/layout/app-shell";

/** The platform area: its own navigation and no financial module, so no link leads into one. */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations("Administration");
  const people = t("sectionPeople"),
    platform = t("sectionPlatform"),
    records = t("sectionRecords");
  return (
    <AppShell
      account
      homeHref="/admin"
      privacyToggle={false}
      languageMenu
      accountMenu={{
        title: t("accountTitle"),
        description: t("accountScope"),
        links: false,
      }}
      navigation={[
        { href: "/admin", label: t("overview"), icon: LayoutDashboard },
        {
          href: "/admin/users",
          label: t("users"),
          icon: UsersRound,
          matchPrefix: true,
          section: people,
        },
        {
          href: "/admin/security",
          label: t("security"),
          icon: KeyRound,
          section: people,
        },
        {
          href: "/admin/integrations",
          label: t("integrations"),
          icon: PlugZap,
          section: platform,
        },
        {
          href: "/admin/email",
          label: t("emailPanel.title"),
          icon: Mail,
          section: platform,
        },
        {
          href: "/admin/operations",
          label: t("operations"),
          icon: ServerCog,
          section: platform,
        },
        {
          href: "/admin/audit",
          label: t("audit"),
          icon: ScrollText,
          section: records,
        },
      ]}
    >
      {/* Nothing here is a financial value: the visitor's privacy preference must not hide meters. */}
      <FinancialPrivacyProvider initialHidden={false}>
        {children}
      </FinancialPrivacyProvider>
      <p className="mt-8 text-center text-xs text-muted-foreground">
        {t("beta")}
      </p>
    </AppShell>
  );
}
