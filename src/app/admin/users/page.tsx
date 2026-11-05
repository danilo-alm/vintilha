import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { SearchX, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CollectionCard } from "@/components/ui/collection-card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { Stat, StatGrid } from "@/components/ui/stat";
import { identityPage } from "@/entrypoints/identity";
import type { Participant } from "@/modules/administration/application/administration";
import { AccessForm } from "@/modules/administration/components/access-form";
import { AccountSearch } from "@/modules/administration/components/account-search";
import {
  AccountAvatar,
  AccountBadges,
} from "@/modules/administration/components/account-identity";

const statuses = ["all", "active", "blocked", "pending"] as const;
type Status = (typeof statuses)[number];
const matches: Record<Status, (person: Participant) => boolean> = {
  all: () => true,
  active: (person) => !person.blocked && !person.mustChangePassword,
  blocked: (person) => person.blocked,
  pending: (person) => person.mustChangePassword,
};
const text = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";

export default async function AdminUsers({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { administration, cookie } = await identityPage(true);
  const [users, t, format] = await Promise.all([
    administration.list(cookie),
    getTranslations("Administration"),
    getFormatter(),
  ]);
  const query = text(params.q).trim();
  const status = statuses.find((v) => v === params.status) ?? "all";
  const needle = query.toLocaleLowerCase();
  const shown = users.filter(
    (person) =>
      matches[status](person) &&
      (!needle ||
        person.name.toLocaleLowerCase().includes(needle) ||
        person.email.includes(needle)),
  );
  const href = (next: Status) => {
    const search = new URLSearchParams();
    if (query) search.set("q", query);
    if (next !== "all") search.set("status", next);
    const value = search.toString();
    return value ? `/admin/users?${value}` : "/admin/users";
  };
  const newAccount = (
    <FormDialog title={t("createUser")} triggerLabel={t("newAccount")}>
      <AccessForm />
    </FormDialog>
  );
  const notice = text(params.notice);
  return (
    <>
      <PageHeader
        title={t("users")}
        description={t("delivery")}
        actions={users.length > 0 ? newAccount : undefined}
      />
      {notice === "deleted" && (
        <Notice className="mb-3">{t("deletedNotice")}</Notice>
      )}
      {notice === "deletedCleanup" && (
        <Notice tone="warning" className="mb-3">
          {t("deletedCleanupNotice")}
        </Notice>
      )}
      {users.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={t("empty")}
          description={t("emptyHint")}
          action={newAccount}
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <SegmentedNav
              label={t("statusFilter")}
              className="min-w-0 max-w-full"
              scroll={false}
              items={statuses.map((value) => ({
                href: href(value),
                label: `${t(`statuses.${value}`)} ${format.number(users.filter(matches[value]).length)}`,
                current: status === value,
              }))}
            />
            <div className="min-w-0 flex-[1_1_16rem] sm:max-w-sm">
              <AccountSearch query={query} status={status} />
            </div>
          </div>
          <p role="status" className="sr-only">
            {t("accountsFound", { count: shown.length })}
          </p>
          {shown.length === 0 ? (
            <EmptyState
              icon={SearchX}
              tone="neutral"
              title={t("noMatches")}
              action={
                <Button asChild variant="outline">
                  <Link href="/admin/users">{t("clearFilters")}</Link>
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((person) => (
                <CollectionCard
                  key={person.userId}
                  id={`account-${person.userId}`}
                  href={`/admin/users/${person.userId}`}
                  title={person.name}
                  subtitle={
                    <span className="line-clamp-2 break-all">
                      {person.email}
                    </span>
                  }
                  accent={
                    person.blocked
                      ? "var(--danger)"
                      : person.mustChangePassword
                        ? "var(--warning)"
                        : "var(--divider)"
                  }
                  mark={
                    <AccountAvatar name={person.name} muted={person.blocked} />
                  }
                  badges={
                    person.blocked || person.mustChangePassword ? (
                      <AccountBadges
                        blocked={person.blocked}
                        // Beside the name there is room for one state, and being blocked outranks it.
                        mustChangePassword={
                          !person.blocked && person.mustChangePassword
                        }
                      />
                    ) : undefined
                  }
                  primary={
                    <StatGrid className="grid-cols-2">
                      <Stat label={t("lastSignIn")}>
                        {person.lastSignInAt
                          ? format.dateTime(new Date(person.lastSignInAt), {
                              dateStyle: "short",
                              timeStyle: "short",
                            })
                          : t("neverSignedIn")}
                      </Stat>
                      <Stat label={t("activeSessions")}>
                        {format.number(person.activeSessions)}
                      </Stat>
                    </StatGrid>
                  }
                  footer={t("createdAt", {
                    date: format.dateTime(new Date(person.createdAt), {
                      dateStyle: "medium",
                    }),
                  })}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
