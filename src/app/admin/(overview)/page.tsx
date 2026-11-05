import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  Activity,
  ArrowRight,
  CircleAlert,
  KeyRound,
  LogIn,
  PlugZap,
  ScrollText,
  ShieldCheck,
  ShieldOff,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { MetricCard } from "@/components/financial/metric-card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { identityPage } from "@/entrypoints/identity";
import { PersonRow } from "@/modules/administration/components/account-identity";
import { ActivityChart } from "@/modules/administration/components/activity-chart";
import { AuditTimeline } from "@/modules/administration/components/audit-timeline";
import {
  ServiceIcon,
  ServiceStateBadge,
} from "@/modules/administration/components/service-card";

const panelLink =
  "inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-0";

export default async function AdminOverview() {
  const { administration, cookie, account } = await identityPage(true);
  const [data, accounts, platform, t, format] = await Promise.all([
    administration.overview(cookie),
    administration.list(cookie),
    administration.status(cookie),
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const attention = [
    ...(data.blocked > 0
      ? [
          {
            key: "blocked",
            href: "/admin/users?status=blocked",
            icon: ShieldOff,
            tone: "danger" as const,
            label: t("attentionBlocked", { count: data.blocked }),
          },
        ]
      : []),
    ...(data.pending > 0
      ? [
          {
            key: "pending",
            href: "/admin/users?status=pending",
            icon: KeyRound,
            tone: "warning" as const,
            label: t("attentionPending", { count: data.pending }),
          },
        ]
      : []),
    ...platform.services
      .filter((service) => service.state === "unavailable")
      .map((service) => ({
        key: service.id,
        href: "/admin/integrations",
        icon: CircleAlert,
        tone: "danger" as const,
        label: t("attentionService", {
          name: t(`services.${service.id}.name`),
        }),
      })),
  ];
  return (
    <>
      <PageHeader title={t("title")} description={t("scope")} />
      {attention.length > 0 && (
        <Panel
          flush
          className="mb-3"
          title={t("attention")}
          icon={CircleAlert}
          tone="warning"
        >
          <ul className="grid divide-y divide-divider md:grid-cols-2 md:divide-y-0">
            {attention.map((item) => (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className="group flex min-h-12 items-center gap-2.5 px-4 py-2 text-[13px] font-medium transition-colors hover:bg-subtle/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <IconTile icon={item.icon} tone={item.tone} size="sm" />
                  <span className="min-w-0 flex-1">{item.label}</span>
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label={t("participants")}
          value={format.number(data.participants)}
          detail={t("createdRecently", { count: data.createdLast30Days })}
          icon={UsersRound}
          tone="primary"
        />
        <MetricCard
          label={t("activeSessions")}
          value={format.number(data.activeSessions)}
          detail={t("activeSessionsHint")}
          icon={Activity}
          tone="sky"
        />
        <MetricCard
          label={t("signIns")}
          value={format.number(data.signInsLast7Days)}
          detail={t("signInsHint")}
          icon={LogIn}
          tone="teal"
        />
        <MetricCard
          label={t("mfaAdoption")}
          value={t("xOfY", {
            x: format.number(data.twoFactorEnabled),
            y: format.number(data.participants),
          })}
          detail={t("mfaHint")}
          icon={ShieldCheck}
          tone="amber"
        />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          className="lg:col-span-2"
          title={t("activity")}
          description={t("activityHint")}
          icon={Activity}
          tone="primary"
        >
          <ActivityChart activity={data.activity} />
        </Panel>
        <Panel
          flush
          title={t("integrations")}
          icon={PlugZap}
          tone="teal"
          actions={
            <Link href="/admin/integrations" className={panelLink}>
              {t("seeDetails")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        >
          <ul className="divide-y divide-divider">
            {platform.services.map((service) => (
              <li
                key={service.id}
                className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-1.5"
              >
                <ServiceIcon id={service.id} />
                <span className="min-w-0 flex-1 basis-28 text-[13px] leading-5 font-medium">
                  {t(`services.${service.id}.name`)}
                </span>
                <ServiceStateBadge state={service.state} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <Panel
          flush
          className="lg:col-span-2"
          title={t("recentEvents")}
          description={t("auditHint")}
          icon={ScrollText}
          tone="neutral"
          actions={
            <Link href="/admin/audit" className={panelLink}>
              {t("seeAudit")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        >
          <AuditTimeline
            events={data.events}
            administratorId={account.userId}
          />
        </Panel>
        <Panel
          flush
          title={t("recentAccounts")}
          icon={UserPlus}
          tone="primary"
          actions={
            <Link href="/admin/users" className={panelLink}>
              {t("seeAll")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        >
          {accounts.length === 0 ? (
            <div className="p-3">
              <EmptyState
                icon={UsersRound}
                heading="p"
                title={t("empty")}
                className="border-0 py-4"
              />
            </div>
          ) : (
            <ul className="divide-y divide-divider">
              {accounts.slice(0, 5).map((person) => (
                <li key={person.userId}>
                  <PersonRow
                    id={person.userId}
                    name={person.name}
                    email={person.email}
                    blocked={person.blocked}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
