import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  History,
  ShieldAlert,
  ShieldEllipsis,
  UserRound,
} from "lucide-react";
import { FormDialog } from "@/components/ui/form-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { identityPage } from "@/entrypoints/identity";
import { isApplicationFailure } from "@/modules/access/application/access";
import {
  AccessForm,
  EditAccountForm,
} from "@/modules/administration/components/access-form";
import {
  BlockButton,
  DeleteAccountButton,
  RevokeSessionsButton,
} from "@/modules/administration/components/account-actions";
import {
  AccountAvatar,
  AccountBadges,
  MfaBadge,
} from "@/modules/administration/components/account-identity";
import { AuditTimeline } from "@/modules/administration/components/audit-timeline";

/** One sensitive action: what it concerns on the left, the action itself on the right. */
function ActionRow({
  title,
  detail,
  action,
}: {
  title: string;
  detail: string;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-2.5">
      <div className="min-w-0 flex-[1_1_9rem]">
        <p className="text-[13px] leading-5 font-medium">{title}</p>
        <p className="text-xs leading-4 text-muted-foreground">{detail}</p>
      </div>
      {action}
    </li>
  );
}

/** Enough to read the recent story; the whole trail is one link away and keeps the danger zone near. */
const historySize = 8;

export default async function AdminAccount({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { administration, cookie, account } = await identityPage(true);
  const [t, format] = await Promise.all([
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const person = await administration.get(cookie, id).catch((error) => {
    if (
      isApplicationFailure(error) &&
      (error.code === "notFound" || error.code === "invalid")
    )
      notFound();
    throw error;
  });
  const when = (value: string) =>
    format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
    });
  return (
    <>
      <header className="mb-5">
        <Link
          href="/admin/users"
          className="mb-1 inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-muted-foreground hover:text-primary pointer-fine:min-h-7"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {t("users")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 flex-[1_1_18rem] items-start gap-3">
            <AccountAvatar
              name={person.name}
              size="lg"
              muted={person.blocked}
            />
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <h1 className="min-w-0 text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
                  {person.name}
                </h1>
                <AccountBadges
                  blocked={person.blocked}
                  mustChangePassword={person.mustChangePassword}
                />
              </div>
              <p className="text-[13px] leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                {person.email}
              </p>
            </div>
          </div>
          <FormDialog
            title={t("editAccount")}
            triggerLabel={t("editAccount")}
            triggerVariant="outline"
            triggerIcon="pencil"
          >
            <EditAccountForm
              userId={person.userId}
              name={person.name}
              email={person.email}
            />
          </FormDialog>
        </div>
      </header>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel
          title={t("accountFacts")}
          description={t("privacyHelp")}
          icon={UserRound}
          tone="primary"
        >
          <StatGrid className="grid-cols-2 gap-y-5 sm:grid-cols-3">
            <Stat label={t("createdOn")}>{when(person.createdAt)}</Stat>
            <Stat label={t("lastSignIn")}>
              {person.lastSignInAt
                ? when(person.lastSignInAt)
                : t("neverSignedIn")}
            </Stat>
            <Stat label={t("activeSessions")}>
              {format.number(person.activeSessions)}
            </Stat>
            <Stat label={t("mfa")}>
              <MfaBadge enabled={person.twoFactorEnabled} />
            </Stat>
            <Stat label={t("password")}>
              {t(
                person.mustChangePassword
                  ? "passwordPendingShort"
                  : "passwordReady",
              )}
            </Stat>
            <Stat label={t("identifier")}>
              <code className="font-mono text-[11px] leading-4 font-normal break-all">
                {person.userId}
              </code>
            </Stat>
          </StatGrid>
        </Panel>
        <Panel flush title={t("accessPanel")} icon={ShieldEllipsis} tone="teal">
          <ul className="divide-y divide-divider">
            <ActionRow
              title={t("password")}
              detail={t("resetPasswordHint")}
              action={
                <FormDialog
                  title={t("resetPassword")}
                  triggerLabel={t("setTemporary")}
                  triggerVariant="outline"
                  triggerIcon="none"
                  triggerSize="sm"
                >
                  <AccessForm userId={person.userId} />
                </FormDialog>
              }
            />
            <ActionRow
              title={t("sessionsTitle")}
              detail={t("sessionsActive", { count: person.activeSessions })}
              action={
                <RevokeSessionsButton
                  userId={person.userId}
                  activeSessions={person.activeSessions}
                />
              }
            />
            <ActionRow
              title={t("accessTitle")}
              detail={t(person.blocked ? "blocked" : "active")}
              action={
                <BlockButton userId={person.userId} blocked={person.blocked} />
              }
            />
          </ul>
        </Panel>
        <Panel
          className="self-start"
          flush
          title={t("accountHistory")}
          description={t("auditHint")}
          icon={History}
          actions={
            <Link
              href={`/admin/audit?account=${person.userId}`}
              className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-primary hover:underline pointer-fine:min-h-0"
            >
              {t("seeInAudit")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        >
          {person.events.length ? (
            <AuditTimeline
              events={person.events.slice(0, historySize)}
              administratorId={account.userId}
            />
          ) : (
            <EmptyState
              icon={History}
              tone="neutral"
              heading="p"
              title={t("auditEmpty")}
              className="border-0"
            />
          )}
        </Panel>
        <Panel
          className="self-start"
          flush
          title={t("dangerZone")}
          icon={ShieldAlert}
          tone="danger"
        >
          <ul>
            <ActionRow
              title={t("deleteRow")}
              detail={t("deleteHint")}
              action={
                <DeleteAccountButton
                  userId={person.userId}
                  email={person.email}
                />
              }
            />
          </ul>
        </Panel>
      </div>
    </>
  );
}
