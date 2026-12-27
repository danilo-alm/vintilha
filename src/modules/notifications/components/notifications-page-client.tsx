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
import { MotionList } from "@/components/ui/motion-list";
import { todayInBrazil } from "@/lib/brazil-date";
import { useNotificationText } from "./notification-text";
import {
  MarkAllRead,
  NotificationCard,
  type NotificationView,
} from "./notification-list";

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
  const textOf = useNotificationText();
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
  const onlyUnread = filter === "unread";
  const items: NotificationView[] = center.items.map((item) => ({
    id: item.id,
    type: item.type,
    severity: item.severity,
    href: item.href,
    read: !!item.readAt,
    ...textOf(item),
  }));
  const unread = items.filter((item) => !item.read);
  const read = items.filter((item) => item.read);
  const grid = (list: NotificationView[]) => (
    <MotionList of={filter} className="grid gap-2 lg:grid-cols-2">
      {list.map((item) => (
        <li key={item.id} className="min-w-0">
          <NotificationCard item={item} />
        </li>
      ))}
    </MotionList>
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
