import { useState } from "react";
import { Pressable, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useLocale, useTranslations } from "use-intl";
import { spacing, targets } from "@/design/tokens";
import { todayInBrazil } from "@/lib/brazil-date";
import { useRates } from "@/lib/entity-selectors";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import {
  formatRate,
  isManualRate,
} from "@/modules/currencies/components/format";
import { shownRates } from "@/modules/currencies/read-models/rates-page";
import { WriteNotice, useConfirm } from "~/cards/parts";
import { useWrite } from "~/data/use-write";
import { Segmented } from "~/forms/fields";
import { appPath } from "~/navigation";
import { StateDot, TrailChart } from "~/ui/charts";
import { FloatingAdd } from "~/ui/floating-add";
import { HeaderActions } from "~/ui/header-actions";
import { InstitutionMark, Sign } from "~/ui/icon";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Currency = NonNullable<ReturnType<typeof useRates>["data"]>[number];

/** What a foreign currency is worth, where that counts, and every rate that was entered. */
export default function Rates() {
  const t = useTranslations("Exchange");
  const router = useRouter();
  const { currency } = useLocalSearchParams<{ currency?: string }>();
  const { data, error, retry } = useRates();
  const [chosen, setChosen] = useState(currency);
  const view = data?.find(({ code }) => code === chosen) ?? data?.[0];
  const add = `/sheet/accounts/rate${view ? `?currency=${view.code}` : ""}`;
  return (
    <>
      <Stack.Screen options={{ title: t("title") }} />
      <HeaderActions />
      {error ? (
        <LoadError retry={retry} />
      ) : !data ? (
        <Loading blocks={[320, 160, 240]} />
      ) : !view ? (
        <Screen>
          <EmptyState
            title={t("emptyTitle")}
            note={t("emptyNote")}
            action={{
              title: t("setRate"),
              onPress: () => router.push(appPath(add)),
            }}
          />
        </Screen>
      ) : (
        <Screen>
          {data.length > 1 && data.length < 5 && (
            <Segmented
              label={t("chooser")}
              value={view.code as string}
              options={data.map(({ code }) => ({
                value: code as string,
                // Two names fit in a phone; from three on, only the codes do.
                label: data.length > 2 ? code : t("name", { code }),
              }))}
              onChange={setChosen}
            />
          )}
          {data.length > 4 && (
            <Card flush>
              {data.map(({ code }, index) => (
                <Row
                  key={code}
                  last={index === data.length - 1}
                  title={t("name", { code })}
                  chevron={false}
                  value={
                    code === view.code && (
                      <Sign
                        name={{ ios: "checkmark", android: "check" }}
                        tone="primary"
                      />
                    )
                  }
                  onPress={() => setChosen(code)}
                />
              ))}
            </Card>
          )}
          <Worth view={view} />
          <Holders view={view} />
          {view.rates.length > 0 && <Informed key={view.code} view={view} />}
        </Screen>
      )}
      <FloatingAdd add={{ label: t("setRate"), href: add }} />
    </>
  );
}

function Worth({ view }: { view: Currency }) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const format = useFormatter();
  const recordDay = useRecordDay();
  const monthName = useMonthName();
  const detail = useReadingDetail();
  const today = todayInBrazil();
  const { current, trail } = view;
  if (!current && !view.rates.length)
    return <Notice tone="warning">{t("missingNote")}</Notice>;
  return (
    <Card>
      <Text tone="muted-foreground">
        {t("worth", { unit: t("unit", { code: view.code }) })}
      </Text>
      <Text
        size="total"
        weight="semibold"
        adjustsFontSizeToFit
        numberOfLines={1}
      >
        {formatRate(current?.rate ?? "0.00", locale)}
      </Text>
      {current && (
        <Text tone="muted-foreground">
          {t(isManualRate(current.source) ? "sinceManual" : "sinceSource", {
            source: current.source,
            date: format.dateTime(new Date(`${current.date}T12:00:00Z`), {
              day: "numeric",
              month: "long",
              ...(current.date.startsWith(today.slice(0, 4))
                ? {}
                : { year: "numeric" }),
              timeZone: "UTC",
            }),
          })}
        </Text>
      )}
      {trail.length > 1 && (
        <View style={{ marginTop: spacing[4] }}>
          <TrailChart
            smooth
            height={190}
            label={t("trail", { name: t("name", { code: view.code }) })}
            points={trail.map((point) => ({
              x: point.at,
              value: point.value,
              detail: detail(
                recordDay(point.date),
                t("name", { code: view.code }),
                formatRate(point.value, locale),
              ),
              mark:
                point.id === current?.id
                  ? ("today" as const)
                  : point.date > today
                    ? ("plan" as const)
                    : ("done" as const),
              ...((point.highest || point.id === current?.id) && {
                label: formatRate(point.value, locale).replace(/^R\$\s*/u, ""),
              }),
            }))}
            axis={trail.map((point, index) => ({
              x: point.at,
              text:
                point.date.slice(0, 7) === trail[index - 1]?.date.slice(0, 7)
                  ? ""
                  : monthName(point.date, "short"),
            }))}
          />
        </View>
      )}
    </Card>
  );
}

function Holders({ view }: { view: Currency }) {
  const t = useTranslations("Exchange");
  return (
    <Panel title={t("whereUsed")}>
      {view.holders.length ? (
        view.holders.map(({ account, balance, presentation }, index) => (
          <Row
            key={account.id}
            inset={false}
            last={index === view.holders.length - 1}
            href={`/app/accounts/${account.id}`}
            lead={
              <InstitutionMark
                institutionId={account.institutionId}
                type={account.type}
              />
            }
            title={account.nickname}
            note={
              <Money
                size="small"
                tone="muted-foreground"
                value={balance}
                currency={account.currency}
              />
            }
            value={
              presentation !== null && (
                <Money size="field" weight="semibold" value={presentation} />
              )
            }
          />
        ))
      ) : (
        <Text tone="muted-foreground">{t("notUsed")}</Text>
      )}
    </Panel>
  );
}

function Informed({ view }: { view: Currency }) {
  const t = useTranslations("Exchange");
  const colors = useColors();
  const locale = useLocale();
  const recordDay = useRecordDay();
  const confirm = useConfirm();
  const { pending, error, send } = useWrite();
  const [all, setAll] = useState(false);
  const today = todayInBrazil();
  const hidden = view.rates.length - shownRates;
  return (
    <Panel title={t("informed")} note={t("informedNote")}>
      <WriteNotice error={error} />
      {(all ? view.rates : view.rates.slice(0, shownRates)).map((rate) => {
        const label = t("deleteLabel", {
          currency: rate.currency,
          date: recordDay(rate.date),
        });
        return (
          <View
            key={rate.id}
            style={{
              minHeight: 48,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              borderBottomWidth: 1,
              borderBottomColor: colors.divider,
            }}
          >
            <StateDot state={rate.date > today ? "plan" : "done"} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text>{recordDay(rate.date)}</Text>
              {!isManualRate(rate.source) && (
                <Text size="small" tone="muted-foreground" numberOfLines={1}>
                  {rate.source}
                </Text>
              )}
            </View>
            {rate.id === view.current?.id && (
              <Badge tone="primary">{t("inUse")}</Badge>
            )}
            <Text weight="semibold" style={{ flexShrink: 0 }}>
              {formatRate(rate.rate, locale)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={pending}
              onPress={() =>
                confirm(
                  label,
                  t("deleteNote"),
                  t("delete"),
                  () => void send(`/api/ledger/rates/${rate.id}`, "DELETE", {}),
                )
              }
              style={({ pressed }) => ({
                width: targets.touch,
                height: targets.touch,
                marginRight: -spacing[3],
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed || pending ? 0.5 : 1,
              })}
            >
              <Sign name={{ ios: "trash", android: "delete" }} size={17} />
            </Pressable>
          </View>
        );
      })}
      {hidden > 0 && !all && (
        <Button
          variant="ghost"
          title={t("moreRates", { count: hidden })}
          onPress={() => setAll(true)}
        />
      )}
    </Panel>
  );
}
