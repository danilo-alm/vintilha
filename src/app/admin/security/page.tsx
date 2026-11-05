import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  CircleCheck,
  KeyRound,
  ShieldCheck,
  ShieldOff,
  ShieldQuestion,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { type Tone } from "@/components/ui/icon-tile";
import { Meter } from "@/components/ui/meter";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { identityPage } from "@/entrypoints/identity";
import type { Participant } from "@/modules/administration/application/administration";
import { PersonRow } from "@/modules/administration/components/account-identity";

const listSize = 5;

function PeopleList({
  title,
  description,
  icon,
  tone,
  people,
  empty,
  trailing,
  moreHref,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  tone: Tone;
  people: readonly Participant[];
  empty: string;
  trailing?: (person: Participant) => ReactNode;
  /** Only where the accounts page can show the same selection. */
  moreHref?: string;
}) {
  const t = useTranslations("Administration");
  const hidden = people.length > listSize;
  return (
    <Panel
      flush
      title={title}
      description={description}
      icon={icon}
      tone={tone}
      actions={
        hidden && moreHref ? (
          <Link
            href={moreHref}
            className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-0"
          >
            {t("seeAll")}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        ) : undefined
      }
    >
      {people.length === 0 ? (
        <p className="flex min-h-14 items-center gap-2 px-4 py-3 text-[13px] leading-5 text-muted-foreground">
          <CircleCheck
            aria-hidden="true"
            className="size-4 shrink-0 text-success"
          />
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-divider">
          {people.slice(0, listSize).map((person) => (
            <li key={person.userId}>
              <PersonRow
                id={person.userId}
                name={person.name}
                email={person.email}
                blocked={person.blocked}
                trailing={trailing?.(person)}
              />
            </li>
          ))}
        </ul>
      )}
      {hidden && (
        <p className="border-t border-divider px-4 py-2 text-xs leading-4 text-muted-foreground tabular-nums">
          {t("listShowing", { shown: listSize, total: people.length })}
        </p>
      )}
    </Panel>
  );
}

export default async function AdminSecurity() {
  const { administration, cookie } = await identityPage(true);
  const [users, t, format] = await Promise.all([
    administration.list(cookie),
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const withMfa = users.filter((person) => person.twoFactorEnabled).length;
  const pending = users.filter((person) => person.mustChangePassword);
  const blocked = users.filter((person) => person.blocked).length;
  const sessions = users.reduce((sum, v) => sum + v.activeSessions, 0);
  const percent = users.length ? (withMfa / users.length) * 100 : 0;
  const oldest = (a: Participant, b: Participant) =>
    a.createdAt.localeCompare(b.createdAt);
  return (
    <>
      <PageHeader title={t("security")} description={t("securityHint")} />
      {users.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={t("securityEmpty")}
          description={t("emptyHint")}
        />
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Panel
              title={t("mfaAdoption")}
              description={t("mfaHelp")}
              icon={ShieldCheck}
              tone="amber"
            >
              <p className="text-2xl leading-8 font-semibold tracking-tight tabular-nums">
                {format.number(percent / 100, { style: "percent" })}
              </p>
              <Meter
                className="mt-1.5"
                tone="teal"
                value={percent}
                label={t("mfaAdoption")}
              />
              <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
                {t("mfaCount", { x: withMfa, y: users.length })}
              </p>
            </Panel>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetricCard
                label={t("passwordPendingShort")}
                value={format.number(pending.length)}
                detail={t("pendingTileHint")}
                icon={KeyRound}
                tone="warning"
              />
              <MetricCard
                label={t("blockedPlural")}
                value={format.number(blocked)}
                detail={t("blockedTileHint")}
                icon={ShieldOff}
                tone="danger"
              />
              <MetricCard
                className="max-sm:col-span-2"
                label={t("activeSessions")}
                value={format.number(sessions)}
                detail={t("activeSessionsHint")}
                icon={Activity}
                tone="sky"
              />
            </div>
          </div>
          <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
            <PeopleList
              title={t("listPending")}
              description={t("listPendingHint")}
              icon={KeyRound}
              tone="warning"
              people={pending.toSorted(oldest)}
              moreHref="/admin/users?status=pending"
              empty={t("listPendingEmpty")}
              trailing={(person) => (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {format.dateTime(new Date(person.createdAt), {
                    dateStyle: "short",
                  })}
                </span>
              )}
            />
            <PeopleList
              title={t("listNoMfa")}
              description={t("listNoMfaHint")}
              icon={ShieldQuestion}
              tone="amber"
              people={users
                .filter((person) => !person.twoFactorEnabled && !person.blocked)
                .toSorted(oldest)}
              empty={t("listNoMfaEmpty")}
            />
            <PeopleList
              title={t("listSessions")}
              description={t("listSessionsHint")}
              icon={Activity}
              tone="sky"
              people={users
                .filter((person) => person.activeSessions > 0)
                .toSorted((a, b) => b.activeSessions - a.activeSessions)}
              empty={t("listSessionsEmpty")}
              trailing={(person) => (
                <Badge>
                  {t("sessionsCount", { count: person.activeSessions })}
                </Badge>
              )}
            />
          </div>
        </>
      )}
    </>
  );
}
