"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { BookOpenCheck } from "lucide-react";
import { OverviewIcon } from "@/components/icons";
import { AppShell } from "./app-shell";

/** Shell for the public module catalog; signed-in visitors also get the account menu. */
export function WorkspaceShell({
  children,
  persistent = false,
}: {
  children: ReactNode;
  persistent?: boolean;
}) {
  const t = useTranslations("Workspace");
  const a = useTranslations("Areas");
  return (
    <AppShell
      account={persistent}
      homeHref={persistent ? "/app" : "/"}
      navigation={
        persistent
          ? [
              { href: "/app", label: a("overview"), icon: OverviewIcon },
              { href: "/modules", label: t("modules"), icon: BookOpenCheck },
            ]
          : [{ href: "/modules", label: t("modules"), icon: BookOpenCheck }]
      }
    >
      {children}
    </AppShell>
  );
}
