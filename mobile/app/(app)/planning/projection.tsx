import { useState, type ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePlanningPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import {
  useAheadAxis,
  useAheadMarks,
} from "@/modules/planning/components/ahead-marks";
import { useProjectionWords } from "@/modules/planning/components/projection-words";
import { addDays } from "@/modules/planning/domain/calendar";
import { DateField, FieldGroup } from "~/forms/fields";
import { offerOptions } from "~/forms/options";
import { ChoiceChip, isZero } from "~/planning/parts";
import { apiOrigin } from "~/session/api";
import { ShareBar, ShareMark, TrailChart } from "~/ui/charts";
import { HeaderActions } from "~/ui/header-actions";
import { Help } from "~/ui/help";
import { InstitutionMark } from "~/ui/icon";
import {
  Anchor,
  Badge,
  Button,
  LoadError,
  Loading,
  Notice,
  Panel,
  Row,
  Screen,
} from "~/ui/layout";
import { SumTotal } from "~/ui/sum";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Data = NonNullable<
  ReturnType<typeof usePlanningPage<"projection">>["data"]
>;

export default function Projection() {
  const t = useTranslations("Planning");
  const params = useLocalSearchParams<{ until?: string; reserve?: string }>();
  const [until, setUntil] = useState(params.until ?? null);
  const [deduct, setDeduct] = useState(params.reserve !== "no");
  const [picking, setPicking] = useState(false);
  const query = usePlanningPage(
    "projection",
    new URLSearchParams({
      ...(until && { until }),
      ...(!deduct && { reserve: "no" }),
    }).toString(),
  );
  const title = <Stack.Screen options={{ title: t("nav_projection") }} />;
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
        <Loading blocks={[520, 260]} />
      </>
    );
  const { data } = query;
  return (
    <>
      {title}
      <HeaderActions />
      <Screen>
        <Anchor>
          <Answer
            data={data}
            onUntil={(value) => {
              setPicking(value === "other");
              if (value !== "other") setUntil(value || null);
            }}
            onDeduct={setDeduct}
          />
        </Anchor>
        {picking && (
          <FieldGroup>
            <DateField
              label={t("until")}
              value={data.view.projection.until}
              min={addDays(data.view.today, 1)}
              onChange={setUntil}
            />
          </FieldGroup>
        )}
        {data.view.projection.limitations.map((code) => (
          <Notice key={code} tone="warning">
            {t(`limit_${code}`)}
          </Notice>
        ))}
        <Sum data={data} />
        <Accounts data={data} />
        <WhatIf />
      </Screen>
    </>
  );
}

/** How much there will be, until when, and the way there. */
function Answer({
  data,
  onUntil,
  onDeduct,
}: {
  data: Data;
  onUntil: (value: string) => void;
  onDeduct: (deduct: boolean) => void;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const m = useTranslations("Mobile");
  const router = useRouter();
  const axis = useAheadAxis();
  const marks = useAheadMarks();
  const { view } = data;
  const names = useProjectionWords()(data);
  const { projection, deductReservations, split } = view;
  const { until, consolidated } = projection;
  const choose = (
    title: string,
    value: string,
    options: { value: string; label: string }[],
    onChange: (value: string) => void,
  ) => {
    offerOptions({ title, value, options, onChange });
    router.push("/sheet/options");
  };
  return (
    <View style={{ gap: spacing[2] }}>
      <View style={styles.pair}>
        <Text tone="muted-foreground" style={{ flexShrink: 1 }}>
          {p(deductReservations ? "freeOn" : "inAccountsOn", {
            date: names.longDay,
          })}
        </Text>
        <Help label={t("nav_projection")}>{t("projectionNote")}</Help>
      </View>
      <Money
        size="total"
        weight="semibold"
        tone="auto"
        value={consolidated.projected}
      />
      <View style={styles.chips}>
        <ChoiceChip
          label={p("untilWhenMenu")}
          text={names.until}
          onPress={() =>
            choose(
              p("untilWhenMenu"),
              view.automaticUntil ? "" : until,
              [
                { value: "", label: names.usual },
                ...[60, 90, 180, 365].map((days) => ({
                  value: addDays(view.today, days),
                  label: p("inDays", { days }),
                })),
                { value: "other", label: p("otherDate") },
              ],
              onUntil,
            )
          }
        />
        <ChoiceChip
          label={p("goalsMenu")}
          text={p(deductReservations ? "deductGoals" : "keepGoals")}
          onPress={() =>
            choose(
              p("goalsMenu"),
              deductReservations ? "yes" : "no",
              [
                { value: "yes", label: p("deductGoals") },
                { value: "no", label: p("keepGoals") },
              ],
              (value) => onDeduct(value === "yes"),
            )
          }
        />
      </View>
      {view.trail && (
        <TrailChart
          height={176}
          label={m("projectionTrail", { date: names.longDay })}
          points={marks(view.trail)}
          axis={axis(view.today, until)}
        />
      )}
      {split && (
        <View style={{ gap: spacing[2] }}>
          <ShareBar
            size="xl"
            parts={[
              { key: "free", share: split.shares.free, tone: "trail" },
              { key: "reserved", share: split.shares.reserved, tone: "today" },
            ]}
          />
          <Part
            tone="trail"
            label={p(deductReservations ? "free" : "inTheAccounts")}
            value={consolidated.projected}
          />
          {deductReservations && !isZero(consolidated.reserved) && (
            <Part
              tone="today"
              label={p("savedForGoals")}
              value={consolidated.reserved}
            />
          )}
        </View>
      )}
    </View>
  );
}

function Part({
  tone,
  label,
  value,
}: {
  tone: "trail" | "today";
  label: string;
  value: string | null;
}) {
  return (
    <View style={styles.pair}>
      <ShareMark tone={tone} />
      <Text style={{ flex: 1 }}>{label}</Text>
      <Money weight="semibold" value={value} />
    </View>
  );
}

/** From what there is today to what is left: every line of it, and the same total as above. */
function Sum({ data }: { data: Data }) {
  const p = useTranslations("Plans");
  const colors = useColors();
  const day = useDayMonth();
  const { view } = data;
  const names = useProjectionWords()(data);
  const { projection, lines, split, deductReservations } = view;
  const { consolidated, until } = projection;
  const line = (key: string, label: string, value: ReactNode, rule = false) => (
    <View
      key={key}
      style={[
        styles.line,
        rule && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.divider,
        },
      ]}
    >
      <Text tone="muted-foreground" style={{ flex: 1 }}>
        {label}
      </Text>
      {value}
    </View>
  );
  return (
    <Panel title={p("howItGets")}>
      {line(
        "today",
        p("accountsToday"),
        <Money weight="medium" tone="auto" value={consolidated.balance} />,
      )}
      {lines.map((one) =>
        line(
          one.key,
          names.line(one),
          <Money
            weight="medium"
            signed
            tone={one.amount.startsWith("-") ? "danger" : "success"}
            value={one.amount}
          />,
        ),
      )}
      {deductReservations && !isZero(consolidated.reserved) && split && (
        <>
          {line(
            "subtotal",
            p("inAccountsOn", { date: day(until) }),
            <Money weight="medium" tone="auto" value={split.subtotal} />,
            true,
          )}
          {line(
            "goals",
            p("savedForGoals"),
            <Money
              weight="medium"
              sign="minus"
              tone="today"
              value={consolidated.reserved}
            />,
          )}
        </>
      )}
      <SumTotal
        label={p(deductReservations ? "free" : "inTheAccounts")}
        value={consolidated.projected}
      />
    </Panel>
  );
}

function Accounts({ data: { view, accounts } }: { data: Data }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const router = useRouter();
  const day = useDayMonth();
  const { changed, still } = view.accounts;
  return (
    <Panel
      title={p("inEachAccount")}
      note={p(
        view.deductReservations ? "inEachAccountNote" : "inEachAccountAll",
        { date: day(view.projection.until) },
      )}
    >
      {changed.map((row, index) => {
        const account = accounts.find(({ id }) => id === row.accountId);
        return (
          <Row
            key={row.accountId ?? "none"}
            inset={false}
            last={index === changed.length - 1}
            href={row.accountId ? `/app/accounts/${row.accountId}` : undefined}
            lead={
              <InstitutionMark
                institutionId={account?.institutionId}
                type={account?.type}
                size={28}
              />
            }
            title={row.accountId ? row.name : p("noAccountLine")}
            note={
              row.deficit ? (
                <Badge tone="danger">{t("deficit")}</Badge>
              ) : undefined
            }
            value={
              <Money weight="semibold" tone="auto" value={row.projected} />
            }
            valueNote={
              <Text size="small" tone="muted-foreground">
                {p.rich("todayAmount", {
                  amount: () => (
                    <Money key="amount" inline value={row.balance} />
                  ),
                })}
              </Text>
            }
          />
        );
      })}
      {still && (
        <Text
          size="small"
          tone="muted-foreground"
          style={{ marginTop: spacing[2] }}
        >
          {p.rich("unchanged", {
            count: still.names.length,
            names: format.list(still.names),
            amount: () => <Money key="amount" inline value={still.total} />,
          })}
        </Text>
      )}
      {accounts.length === 0 && (
        <Button
          variant="soft"
          title={t("openAccounts")}
          onPress={() => router.push("/accounts" as never)}
        />
      )}
    </Panel>
  );
}

/** Simulations compare many numbers side by side: that stays on the website. */
function WhatIf() {
  const p = useTranslations("Plans");
  const m = useTranslations("Mobile");
  return (
    <Panel title={p("whatIf")}>
      <Text tone="muted-foreground">{p("whatIfNote")}</Text>
      <Button
        variant="soft"
        title={m("openOnWeb")}
        style={{ marginTop: spacing[3] }}
        onPress={() =>
          void Linking.openURL(`${apiOrigin}/app/planning/projection`)
        }
      />
    </Panel>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", alignItems: "center", gap: 10 },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginVertical: spacing[1],
  },
  line: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
