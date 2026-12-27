import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { useMonthName } from "@/lib/use-day-month";
import {
  bankName,
  dayInBrazil,
  stepText,
  useContents,
  useReadingTime,
  useStateLine,
} from "@/modules/open-finance/connection-texts";
import {
  canRead,
  connectionsPage,
  type ConnectionItem,
} from "@/modules/open-finance/read-models/connections";
import { useBankUpdate } from "@/modules/open-finance/use-bank-update";
import { useConnectionsPage } from "~/connections/data";
import {
  bankSheet,
  CoverageTrail,
  Notices,
  StateBadge,
} from "~/connections/parts";
import { Setup } from "~/connections/setup";
import { FloatingAdd } from "~/ui/floating-add";
import { Help } from "~/ui/help";
import { Chevron, InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  Button,
  Card,
  LoadError,
  Loading,
  Row,
  Screen,
} from "~/ui/layout";
import { Text } from "~/ui/text";

type Page = ReturnType<typeof connectionsPage>;
const nameOf = ({ connection }: ConnectionItem) =>
  bankName({
    catalogId: connection.catalogId,
    name: connection.institutionName,
  });

/** Every bank that is read by itself, or how to get to the first one. */
export default function Connections() {
  const t = useTranslations("Connections");
  const router = useRouter();
  const { view, failed, reload, retry, request } = useConnectionsPage();
  const { updating, error, update } = useBankUpdate(
    request,
    reload,
    () =>
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
  const title = <Stack.Screen options={{ title: t("title") }} />;
  if (failed)
    return (
      <>
        {title}
        <LoadError retry={retry} />
      </>
    );
  if (!view)
    return (
      <>
        {title}
        <Loading blocks={[240, 110, 110, 110]} />
      </>
    );
  if (!view.connections.length)
    return (
      <>
        {title}
        <Screen onRefresh={reload}>
          <Notices view={view} error="" />
          <Setup view={view} request={request} onKeysSaved={reload} />
        </Screen>
      </>
    );
  const page = connectionsPage(view, {
    today: todayInBrazil(),
    dayOf: dayInBrazil,
  });
  return (
    <>
      {title}
      <Screen onRefresh={reload}>
        <Notices view={view} error={error} />
        {page.lines.length > 0 && <UpToDate page={page} read={canRead(view)} />}
        {page.items.map((item) => (
          <Bank
            key={item.connection.id}
            item={item}
            pending={updating === item.connection.id}
            busy={updating !== null}
            onUpdate={() => void update(item.connection.id)}
          />
        ))}
        {view.keys && (
          <Card flush>
            <Row
              title={t("keys")}
              note={t("clientIdEndsIn", { end: view.keys.hint })}
              onPress={() => router.push("/sheet/connections/keys" as never)}
              last
            />
          </Card>
        )}
      </Screen>
      {canRead(view) && (
        <FloatingAdd
          add={{ label: t("add"), href: "/sheet/connections/bank" }}
        />
      )}
    </>
  );
}

/** Up to when each bank has told, all on the same axis. */
function UpToDate({ page, read }: { page: Page; read: boolean }) {
  const t = useTranslations("Connections");
  const monthName = useMonthName();
  const { day, moment } = useReadingTime();
  const { lines, current, late, months } = page;
  const aside = !read
    ? t("nothingRead")
    : late && t("late", { bank: nameOf(late), count: late.behind ?? 0 });
  return (
    <Anchor>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text tone="muted-foreground" accessibilityRole="header">
          {t("upToDate")}
        </Text>
        <Help label={t("upToDate")}>{t("readingHelp")}</Help>
      </View>
      <Text size="total" weight="semibold">
        {t("upToDateCount", { current, total: lines.length })}
      </Text>
      {aside && <Text>{aside}</Text>}
      <View style={{ marginTop: spacing[3], gap: spacing[3] }}>
        {lines.map((item) => {
          const { connection, coverage, state } = item;
          const stopped = state === "stopped";
          const last = connection.lastConsultedAt!;
          return (
            <View key={connection.id} accessible style={{ gap: 6 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <InstitutionMark
                  institutionId={connection.catalogId}
                  size={20}
                />
                <Text weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                  {nameOf(item)}
                </Text>
                <Text
                  size="small"
                  tone={stopped ? "danger" : "muted-foreground"}
                >
                  {stopped ? t("stoppedOn", { day: day(last) }) : moment(last)}
                </Text>
              </View>
              <CoverageTrail coverage={coverage} problem={stopped} />
            </View>
          );
        })}
      </View>
      <View aria-hidden style={{ height: 18, marginHorizontal: 6 }}>
        {months
          .filter((_, index) => index % 2 === 0)
          .map(({ month, at }) => (
            <View
              key={month}
              style={{
                position: "absolute",
                left: `${at}%`,
                width: 48,
                marginLeft: -24,
                alignItems: "center",
              }}
            >
              <Text size="small" tone="muted-foreground">
                {monthName(month, "short")}
              </Text>
            </View>
          ))}
        <Text
          size="small"
          weight="semibold"
          tone="today"
          style={{ position: "absolute", right: -6 }}
        >
          {t("now")}
        </Text>
      </View>
    </Anchor>
  );
}

/** The whole card opens the bank; the button is there only when it waits for the person. */
function Bank({
  item,
  pending,
  busy,
  onUpdate,
}: {
  item: ConnectionItem;
  pending: boolean;
  busy: boolean;
  onUpdate: () => void;
}) {
  const t = useTranslations("Connections");
  const router = useRouter();
  const contents = useContents();
  const line = useStateLine();
  const { moment } = useReadingTime();
  const { connection, state, step, urgent } = item;
  return (
    <Card style={{ gap: spacing[3] }}>
      <Pressable
        accessible
        accessibilityRole="link"
        onPress={() => router.push(`/connections/${connection.id}` as never)}
        style={({ pressed }) => [
          { gap: spacing[3] },
          pressed && { opacity: 0.6 },
        ]}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing[3],
          }}
        >
          <InstitutionMark institutionId={connection.catalogId} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text weight="semibold" numberOfLines={2}>
              {nameOf(item)}
            </Text>
            <Text size="small" tone="muted-foreground" numberOfLines={1}>
              {contents(item.counts) ||
                t("addedAt", { moment: moment(connection.acceptedAt, true) })}
            </Text>
          </View>
          <StateBadge state={state} />
          <Chevron />
        </View>
        <Text>{line(item)}</Text>
      </Pressable>
      {urgent && step && (
        <Button
          title={t(stepText(item, pending))}
          variant="soft"
          pending={pending}
          disabled={busy && !pending}
          onPress={() =>
            step === "update"
              ? onUpdate()
              : router.push(
                  bankSheet({
                    connection: connection.id,
                    start: step === "resume" ? "read" : "id",
                  }),
                )
          }
        />
      )}
    </Card>
  );
}
