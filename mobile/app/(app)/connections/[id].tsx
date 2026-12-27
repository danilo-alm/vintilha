import { useState } from "react";
import { View } from "react-native";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { AccountsIcon, CardsIcon, InvestmentsIcon } from "@/components/icons";
import { spacing } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  bankName,
  dayInBrazil,
  stepText,
  useReadingText,
  useReadingTime,
  useStateLine,
} from "@/modules/open-finance/connection-texts";
import type { FinanceRequest } from "@/modules/open-finance/finance-request";
import {
  asksPerson,
  canRead,
  connectionDetail,
  type ConnectionLink,
  type Reading,
} from "@/modules/open-finance/read-models/connections";
import { useBankContents } from "@/modules/open-finance/use-bank-contents";
import { useBankUpdate } from "@/modules/open-finance/use-bank-update";
import { useConnectionsPage } from "~/connections/data";
import {
  Alarm,
  bankSheet,
  CoverageTrail,
  Notices,
  PluggyButton,
  Stage,
} from "~/connections/parts";
import { confirmRemoval } from "~/forms/record";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { IconTile, InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  Button,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { Money, Text } from "~/ui/text";

type Item = NonNullable<ReturnType<typeof connectionDetail>>;
/** How many readings answer "is it working?"; older ones add nothing. */
const shownReadings = 5;

/** One bank: up to when it told, what comes from it, the last readings and its tie to Pluggy. */
export default function Connection() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTranslations("Connections");
  const locale = useLocale();
  const router = useRouter();
  const { day } = useReadingTime();
  const { view, failed, reload, retry, request } = useConnectionsPage();
  const { updating, error, update } = useBankUpdate(
    request,
    reload,
    () =>
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  );
  const item =
    view &&
    connectionDetail(view, id, { today: todayInBrazil(), dayOf: dayInBrazil });
  if (!view || !item)
    return (
      <>
        <Stack.Screen options={{ title: view ? t("notFound") : "" }} />
        {failed ? (
          <LoadError retry={retry} />
        ) : !view ? (
          <Loading blocks={[170, 200, 220]} />
        ) : (
          <Screen onRefresh={reload}>
            <Notice tone="warning">{t("notFoundNote")}</Notice>
          </Screen>
        )}
      </>
    );
  const { connection, state, step } = item;
  const { lastResult, lastConsultedAt: last } = connection;
  const readable = canRead(view);
  const names = lastResult?.failedNames;
  return (
    <>
      <Stack.Screen
        options={{
          title: bankName({
            catalogId: connection.catalogId,
            name: connection.institutionName,
          }),
        }}
      />
      <HeaderActions />
      <Screen onRefresh={reload}>
        <Notices view={view} error={error} />
        {readable && asksPerson(connection) && (
          <Alarm title={t("askedToConfirm")} note={t("confirmAtPluggy")}>
            <PluggyButton />
          </Alarm>
        )}
        {connection.awaitingResources && (
          <Notice tone="info">{t("awaitingResources")}</Notice>
        )}
        {!!lastResult?.failed && (
          <Notice tone="danger">
            {names?.length
              ? t("failedNotice", {
                  names: new Intl.ListFormat(locale).format(names),
                })
              : t("failedNoticeUnnamed")}
          </Notice>
        )}
        {connection.partial && !lastResult?.failed && (
          <Notice tone="warning">{t("partialNotice")}</Notice>
        )}
        <Until item={item} readable={readable} />
        {step && (
          <Button
            title={t(stepText(item, updating !== null))}
            pending={updating !== null}
            onPress={() =>
              step === "update"
                ? void update(connection.id)
                : router.push(
                    bankSheet({
                      connection: connection.id,
                      start: step === "resume" ? "read" : "id",
                    }),
                  )
            }
          />
        )}
        {connection.links.length > 0 && (
          <Contents
            links={connection.links}
            staleSince={state === "stopped" && last ? day(last) : null}
          />
        )}
        {connection.readings.length > 0 && (
          <Readings
            readings={connection.readings.slice(0, shownReadings)}
            current={state === "current"}
            expired={connection.status === "expired"}
          />
        )}
        <PluggyTie
          item={item}
          readable={readable}
          busy={updating !== null}
          request={request}
          onChanged={reload}
        />
      </Screen>
    </>
  );
}

function Until({ item, readable }: { item: Item; readable: boolean }) {
  const t = useTranslations("Connections");
  const line = useStateLine();
  const { day, time, moment, wholeDay } = useReadingTime();
  const [opened] = useState(() => Date.now());
  const { connection, state, coverage, since } = item;
  const { lastConsultedAt: last, nextSyncAt } = connection;
  const stopped = state === "stopped";
  const told = coverage && last;
  const next =
    readable &&
    connection.confirmedAt &&
    connection.status === "authorised" &&
    nextSyncAt &&
    Date.parse(nextSyncAt) > opened
      ? nextSyncAt
      : null;
  const aside =
    !told || stopped
      ? line(item)
      : next && t("nextReading", { time: time(next) });
  return (
    <Anchor>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <InstitutionMark institutionId={connection.catalogId} size={24} />
        <Text tone="muted-foreground">
          {t(told ? "dataUntil" : "situation")}
        </Text>
        {told && <Help label={t("dataUntil")}>{t("readingHelp")}</Help>}
      </View>
      <Text size="title" weight="semibold" style={{ marginTop: 4 }}>
        {told
          ? stopped
            ? wholeDay(last)
            : moment(last, true)
          : state === "current"
            ? moment(last!)
            : t(`state_${state}`)}
      </Text>
      {aside && <Text>{aside}</Text>}
      {told && (
        <View style={{ marginTop: spacing[4], gap: 6 }}>
          <CoverageTrail coverage={coverage} problem={stopped} />
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <Text size="small" tone="muted-foreground">
              {since && t("since", { day: day(`${since}T12:00:00Z`) })}
            </Text>
            <Text size="small" weight="semibold" tone="today" aria-hidden>
              {t("now")}
            </Text>
          </View>
        </View>
      )}
    </Anchor>
  );
}

const icons = {
  account: AccountsIcon,
  card: CardsIcon,
  investment: InvestmentsIcon,
};
function Contents({
  links,
  staleSince,
}: {
  links: readonly ConnectionLink[];
  staleSince: string | null;
}) {
  const t = useTranslations("Connections");
  const contents = useBankContents(links, staleSince);
  if (!contents?.length) return null;
  return (
    <Panel title={t("contents")}>
      {contents.map(
        ({ id, kind, href, name, note, value, currency }, index) => (
          <Row
            key={id}
            inset={false}
            lead={<IconTile icon={icons[kind]} />}
            title={
              <Text weight="medium" numberOfLines={2}>
                {name}
              </Text>
            }
            note={note}
            value={
              <Money
                weight="semibold"
                value={value}
                currency={currency}
                tone={kind === "card" ? undefined : "auto"}
              />
            }
            href={href}
            last={index === contents.length - 1}
          />
        ),
      )}
    </Panel>
  );
}

function Readings({
  readings,
  current,
  expired,
}: {
  readings: readonly Reading[];
  current: boolean;
  expired: boolean;
}) {
  const t = useTranslations("Connections");
  const text = useReadingText();
  const { moment } = useReadingTime();
  return (
    <Panel title={t("readings")}>
      {readings.map((reading, index) => (
        <Stage
          key={`${reading.at}:${index}`}
          compact
          state={
            reading.failed ? "late" : index === 0 && current ? "today" : "done"
          }
          title={text(reading, expired && index === 0)}
          note={moment(reading.at)}
          last={index === readings.length - 1}
        >
          {reading.review > 0 && (
            <Text size="small">{t("leftOut", { count: reading.review })}</Text>
          )}
        </Stage>
      ))}
    </Panel>
  );
}

/** Which identifier this is on Pluggy, and the two ways to change that. */
function PluggyTie({
  item: { connection, state },
  readable,
  busy,
  request,
  onChanged,
}: {
  item: Item;
  readable: boolean;
  busy: boolean;
  request: FinanceRequest;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const common = useTranslations("Common");
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const over = state === "disconnected";
  async function disconnect() {
    setPending(true);
    setFailed(false);
    try {
      await request(`/${encodeURIComponent(connection.id)}/revoke`, "POST");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      setFailed(true);
    }
    await onChanged();
    setPending(false);
  }
  return (
    <Panel title={t("pluggyTie")}>
      <Text tone="muted-foreground">
        {over ? t("historyKept") : t("idEndsIn", { end: connection.itemHint })}
      </Text>
      {failed && (
        <View style={{ marginTop: spacing[3] }}>
          <Notice tone="danger">{t("requestError")}</Notice>
        </View>
      )}
      {!over && (
        <View
          style={{
            flexDirection: "row",
            gap: spacing[2],
            marginTop: spacing[3],
          }}
        >
          {readable && (
            <Button
              title={t("changeId")}
              variant="soft"
              disabled={busy || pending}
              style={{ flex: 1 }}
              onPress={() =>
                router.push(
                  bankSheet({ connection: connection.id, start: "id" }),
                )
              }
            />
          )}
          <Button
            title={t("disconnect")}
            variant="danger"
            disabled={busy}
            pending={pending}
            style={{ flex: 1 }}
            onPress={() =>
              confirmRemoval({
                title: t("disconnect"),
                note: t("disconnectNote"),
                confirm: t("disconnect"),
                cancel: common("cancel"),
                onConfirm: () => void disconnect(),
              })
            }
          />
        </View>
      )}
    </Panel>
  );
}
