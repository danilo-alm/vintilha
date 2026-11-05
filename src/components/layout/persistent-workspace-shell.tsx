"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  CheckCheck,
  CreditCard,
  FileChartColumn,
  Handshake,
  Inbox,
  Landmark,
  LayoutDashboard,
  LineChart,
  ListFilter,
  PlugZap,
  Tags,
} from "lucide-react";
import { AppShell } from "./app-shell";

export function PersistentWorkspaceShell({
  children,
  unread,
}: {
  children: ReactNode;
  /** null: the count could not be read, and the interface simply omits the number. */
  unread: number | null;
}) {
  const a = useTranslations("Areas");
  const daily = a("section_daily"),
    plans = a("section_plans"),
    analysis = a("section_analysis"),
    data = a("section_data");
  return (
    <AppShell
      account
      homeHref="/app"
      notifications={{ href: "/app/notifications", count: unread }}
      navigation={[
        {
          href: "/app",
          label: a("overview"),
          icon: LayoutDashboard,
        },
        {
          href: "/app/accounts",
          label: a("accounts"),
          icon: Landmark,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/transactions",
          label: a("transactions"),
          icon: ListFilter,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/cards",
          label: a("cards"),
          icon: CreditCard,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/review",
          label: a("review"),
          icon: Inbox,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/reconciliation",
          label: a("reconciliation"),
          icon: CheckCheck,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/planning",
          label: a("planning"),
          icon: CalendarClock,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/investments",
          label: a("investments"),
          icon: LineChart,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/sharing",
          label: a("sharing"),
          icon: Handshake,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/reports",
          label: a("reports"),
          icon: FileChartColumn,
          matchPrefix: true,
          section: analysis,
        },
        {
          href: "/app/assistant",
          label: a("assistant"),
          icon: Bot,
          matchPrefix: true,
          section: analysis,
        },
        {
          href: "/app/organization",
          label: a("organization"),
          icon: Tags,
          matchPrefix: true,
          section: data,
        },
        {
          href: "/app/imports",
          label: a("imports"),
          icon: ArrowLeftRight,
          matchPrefix: true,
          section: data,
        },
        {
          href: "/app/connections",
          label: a("connections"),
          icon: PlugZap,
          matchPrefix: true,
          section: data,
        },
      ]}
    >
      {children}
    </AppShell>
  );
}
