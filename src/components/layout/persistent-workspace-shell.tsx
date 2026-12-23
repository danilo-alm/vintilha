"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  AccountsIcon,
  AssistantIcon,
  CardsIcon,
  ConnectionsIcon,
  ImportsIcon,
  InvestmentsIcon,
  OrganizationIcon,
  OverviewIcon,
  PlanningIcon,
  ReconciliationIcon,
  ReportsIcon,
  ReviewIcon,
  SharingIcon,
  TransactionsIcon,
} from "@/components/icons";
import { AppShell } from "./app-shell";
import { useServiceOffered } from "@/lib/service-availability";

export function PersistentWorkspaceShell({
  children,
  unread,
}: {
  children: ReactNode;
  /** null: the count could not be read, and the interface simply omits the number. */
  unread: number | null;
}) {
  const a = useTranslations("Areas");
  // A destination that cannot work yet takes no room; its address still explains itself.
  const assistant = useServiceOffered("ai"),
    connections = useServiceOffered("open-finance");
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
          tab: a("overview"),
          icon: OverviewIcon,
        },
        {
          href: "/app/accounts",
          label: a("accounts"),
          icon: AccountsIcon,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/transactions",
          label: a("transactions"),
          tab: a("transactions"),
          icon: TransactionsIcon,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/cards",
          label: a("cards"),
          tab: a("cards"),
          icon: CardsIcon,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/review",
          label: a("review"),
          icon: ReviewIcon,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/reconciliation",
          label: a("reconciliation"),
          icon: ReconciliationIcon,
          matchPrefix: true,
          section: daily,
        },
        {
          href: "/app/planning",
          label: a("planning"),
          tab: a("planning"),
          icon: PlanningIcon,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/investments",
          label: a("investments"),
          icon: InvestmentsIcon,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/sharing",
          label: a("sharing"),
          icon: SharingIcon,
          matchPrefix: true,
          section: plans,
        },
        {
          href: "/app/reports",
          label: a("reports"),
          icon: ReportsIcon,
          matchPrefix: true,
          section: analysis,
        },
        ...(assistant
          ? [
              {
                href: "/app/assistant",
                label: a("assistant"),
                icon: AssistantIcon,
                matchPrefix: true,
                section: analysis,
              },
            ]
          : []),
        {
          href: "/app/organization",
          label: a("organization"),
          icon: OrganizationIcon,
          matchPrefix: true,
          section: data,
        },
        {
          href: "/app/imports",
          label: a("imports"),
          icon: ImportsIcon,
          matchPrefix: true,
          section: data,
        },
        ...(connections
          ? [
              {
                href: "/app/connections",
                label: a("connections"),
                icon: ConnectionsIcon,
                matchPrefix: true,
                section: data,
              },
            ]
          : []),
      ]}
    >
      {children}
    </AppShell>
  );
}
