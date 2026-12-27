import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing, targets } from "@/design/tokens";
import {
  AccountsIcon,
  AgendaIcon,
  BalanceIcon,
  ImportsIcon,
  PlanningIcon,
  ReportsIcon,
  ReviewIcon,
  TransactionsIcon,
  type IconComponent,
} from "@/components/icons";
import { todayInBrazil } from "@/lib/brazil-date";
import { useNotificationCenter } from "@/lib/entity-selectors";
import { useNotificationText } from "@/modules/notifications/components/notification-text";
import type { NotificationType } from "@/modules/notifications/domain/notifications";
import { useWrite } from "~/data/use-write";
import { Segmented } from "~/forms/fields";
import { appPath } from "~/navigation";
import { onSite } from "~/notifications/on-site";
import { openWeb } from "~/session/web";
import { barIcons } from "~/ui/bar-icons";
import { IconTile, Sign } from "~/ui/icon";
import {
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Screen,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Text } from "~/ui/text";

type Center = NonNullable<ReturnType<typeof useNotificationCenter>["data"]>;
type Alert = Center["items"][number];

const icons: Record<NotificationType, IconComponent> = {
  "due-soon": AgendaIcon,
  budget: AccountsIcon,
  "projected-shortfall": PlanningIcon,
  "suspicious-charge": TransactionsIcon,
  "review-pending": ReviewIcon,
  "import-incomplete": ImportsIcon,
  "balance-difference": BalanceIcon,
  "report-pdf-ready": ReportsIcon,
};

export default function Notifications() {
  const t = useTranslations("Notifications");
  const flow = useTranslations("LedgerFlow");
  const format = useFormatter();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const query = useNotificationCenter();
  const write = useWrite();
  const title = <Stack.Screen options={{ title: t("title") }} />;
  if (query.error)
    return (
      <>
        {title}
        <LoadError retry={query.retry} />
      </>
    );
  if (!query.data)
    return (
      <>
        {title}
        <Loading blocks={[40, 300, 200]} />
      </>
    );
  const { items, preferences } = query.data;
  const unread = items.filter((item) => !item.readAt);
  const read = items.filter((item) => item.readAt);
  const muted = preferences.mutedUntil;
  // Compared by civil day: a mute ending at some moment of today is still in force today.
  const mutedNow = !!muted && muted.slice(0, 10) >= todayInBrazil();
  const mark = (ids?: string[]) =>
    void write.send("/api/notifications/read", "POST", ids ? { ids } : {});
  const list = (name: string, group: readonly Alert[]) =>
    group.length > 0 && (
      <View style={{ gap: 6 }}>
        <Text
          size="small"
          weight="medium"
          tone="muted-foreground"
          accessibilityRole="header"
          style={{ paddingHorizontal: spacing[4], paddingTop: 6 }}
        >
          {name}
        </Text>
        <Card flush>
          {group.map((item, index) => (
            <Line
              key={item.id}
              item={item}
              last={index === group.length - 1}
              busy={write.pending}
              onRead={() => mark([item.id])}
              onOpen={() => {
                // Opening counts as reading, and does not wait for it.
                if (!item.readAt) mark([item.id]);
                if (onSite(item.href)) openWeb(item.href);
                else router.push(appPath(item.href));
              }}
            />
          ))}
        </Card>
      </View>
    );
  return (
    <>
      {title}
      <Stack.Toolbar placement="right">
        {unread.length > 0 && (
          <Stack.Toolbar.Button
            icon={barIcons.check}
            iconRenderingMode="template"
            accessibilityLabel={t("markAll")}
            disabled={write.pending}
            onPress={() => mark()}
          />
        )}
        <Stack.Toolbar.Button
          icon={barIcons.settings}
          iconRenderingMode="template"
          accessibilityLabel={t("tabPreferences")}
          onPress={() => router.push("/notifications/preferences" as never)}
        />
      </Stack.Toolbar>
      <Screen>
        {write.error && <Notice tone="danger">{flow(write.error)}</Notice>}
        {mutedNow && items.length === 0 && (
          <Notice tone="neutral">
            {t("mutedNotice", {
              date: format.dateTime(new Date(muted), {
                dateStyle: "medium",
                timeZone: "America/Sao_Paulo",
              }),
            })}
          </Notice>
        )}
        {items.length === 0 ? (
          <EmptyState title={t("empty")} note={t("emptyNote")} />
        ) : (
          <>
            <Segmented
              label={t("filterLabel")}
              options={[
                {
                  value: "all",
                  label: t("filterAll", { count: items.length }),
                },
                {
                  value: "unread",
                  label: t("filterUnread", { count: unread.length }),
                },
              ]}
              value={filter}
              onChange={setFilter}
            />
            {filter === "unread" && !unread.length ? (
              <EmptyState title={t("allRead")} />
            ) : (
              <>
                {list(t("unread"), unread)}
                {filter === "all" && list(t("read"), read)}
              </>
            )}
          </>
        )}
      </Screen>
    </>
  );
}

/** The whole line opens the alert; marking as read without leaving is its one extra action. */
function Line({
  item,
  last,
  busy,
  onOpen,
  onRead,
}: {
  item: Alert;
  last: boolean;
  busy: boolean;
  onOpen: () => void;
  onRead: () => void;
}) {
  const t = useTranslations("Notifications");
  const colors = useColors();
  const { title, body, when } = useNotificationText()(item);
  const read = !!item.readAt;
  return (
    <View
      style={{
        flexDirection: "row",
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
      }}
    >
      <Pressable
        accessible
        accessibilityRole="link"
        accessibilityLabel={`${read ? "" : `${t("unreadLabel")}: `}${title}. ${body} ${when}`}
        onPress={onOpen}
        style={({ pressed }) => [
          styles.line,
          pressed && { backgroundColor: colors.subtle },
        ]}
      >
        <IconTile
          icon={icons[item.type]}
          tone={
            read
              ? "muted-foreground"
              : item.severity === "warning"
                ? "warning"
                : "primary"
          }
        />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text weight={read ? "regular" : "semibold"} numberOfLines={2}>
            {title}
          </Text>
          <Text size="small" tone="muted-foreground">
            {body}
          </Text>
          <Text size="small" tone="muted-foreground">
            {when}
          </Text>
        </View>
      </Pressable>
      {!read && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("markOne", { title })}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onRead}
          style={({ pressed }) => [
            styles.mark,
            pressed && { backgroundColor: colors.subtle },
          ]}
        >
          <Sign
            name={{ ios: "checkmark.circle", android: "check_circle" }}
            tone="primary"
            size={22}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
    paddingLeft: spacing[4],
    paddingRight: spacing[2],
    paddingVertical: 12,
  },
  mark: {
    width: targets.touch + 8,
    alignItems: "center",
    justifyContent: "center",
  },
});
