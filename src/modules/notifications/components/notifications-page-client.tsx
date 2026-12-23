"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BellOff, CheckCheck } from "lucide-react";
import { useNotificationCenter } from "@/lib/entity-selectors";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  MarkAllRead,
  NotificationCard,
  type NotificationView,
} from "./notification-list";
import { NotificationTabs } from "./notification-tabs";

/** Alerts under the person's preferences, from the synced entities. */
export function NotificationsPageClient({
  filter,
  skeleton,
}: {
  filter?: string;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Notifications");
  const format = useFormatter();
  const query = useNotificationCenter();
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} description={t("intro")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const center = query.data;
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const onlyUnread = filter === "unread";
  const dateOf = (value: string | number | undefined) =>
    typeof value === "string" ? day(value) : "";
  // Alerts hold no amounts: the text is built only from these parameters.
  const items: NotificationView[] = center.items.map((item) => {
    const params = {
      name: String(item.params.name ?? ""),
      date: dateOf(item.params.date),
      count: Number(item.params.count ?? 0),
    };
    const variant =
      item.type === "budget" ? `budget_${item.params.state}` : item.type;
    return {
      id: item.id,
      type: item.type,
      severity: item.severity,
      href: item.href,
      read: !!item.readAt,
      title: t(`title_${variant}` as "title_budget_alert", params),
      body: t(`body_${variant}` as "body_budget_alert", params),
      when: format.dateTime(new Date(item.lastSeenAt), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
      }),
    };
  });
  const unread = items.filter((item) => !item.read);
  const read = items.filter((item) => item.read);
  const grid = (list: NotificationView[]) => (
    <ul className="grid gap-2 lg:grid-cols-2">
      {list.map((item) => (
        <li key={item.id} className="min-w-0">
          <NotificationCard item={item} />
        </li>
      ))}
    </ul>
  );
  const muted = center.preferences.mutedUntil;
  // Compared by civil day: a mute ending at some moment of today is still in force today.
  const mutedNow = !!muted && muted.slice(0, 10) >= todayInBrazil();
  const filterNav = (
    <SegmentedNav
      label={t("filterLabel")}
      scroll={false}
      items={[
        {
          href: "/app/notifications",
          label: t("filterAll", { count: items.length }),
          current: !onlyUnread,
        },
        {
          href: "/app/notifications?filter=unread",
          label: t("filterUnread", { count: unread.length }),
          current: onlyUnread,
        },
      ]}
    />
  );
  return (
    <>
      <NotificationTabs current="center" />
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={unread.length > 0 && <MarkAllRead />}
      />
      {mutedNow && items.length === 0 && (
        <Notice role="note" className="mb-3">
          {t("mutedNotice", {
            date: format.dateTime(new Date(muted!), {
              dateStyle: "medium",
              timeZone: "America/Sao_Paulo",
            }),
          })}
        </Notice>
      )}
      {items.length === 0 ? (
        <EmptyState
          icon={mutedNow ? BellOff : CheckCheck}
          tone={mutedNow ? "neutral" : "success"}
          heading="p"
          title={t("empty")}
          description={t("emptyNote")}
        />
      ) : (
        <>
          {unread.length > 0 ? (
            <Section className="mt-0" title={t("unread")} actions={filterNav}>
              {grid(unread)}
            </Section>
          ) : (
            onlyUnread && (
              <Section className="mt-0" title={t("unread")} actions={filterNav}>
                <EmptyState
                  icon={CheckCheck}
                  tone="success"
                  heading="p"
                  title={t("allRead")}
                />
              </Section>
            )
          )}
          {!onlyUnread && read.length > 0 && (
            <Section
              className={unread.length ? undefined : "mt-0"}
              title={t("read")}
              actions={unread.length ? undefined : filterNav}
            >
              {grid(read)}
            </Section>
          )}
        </>
      )}
    </>
  );
}
