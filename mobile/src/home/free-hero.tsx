import { View } from "react-native";
import { Link } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useDayMonth } from "@/lib/use-day-month";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import type { TrailStep } from "@/modules/balances/read-models/trail";
import { useInvoiceTitle } from "@/modules/cards/components/invoice-title";
import {
  trailMarks,
  useTrailAxis,
} from "@/modules/planning/components/trail-marks";
import type { FreeLine } from "@/modules/planning/read-models/planning";
import { appPath } from "~/navigation";
import { TrailChart } from "~/ui/charts";
import { Anchor } from "~/ui/layout";
import { SumLine, SumTotal } from "~/ui/sum";
import { Money, Text, useMoney } from "~/ui/text";

const areas = {
  invoice: "/app/cards",
  bill: "/app/planning/agenda",
  pending: "/app/transactions?period=all",
  reserved: "/app/planning/goals",
} as const;

/** What is free until the next income, the trail that leads there and the account that closes. */
export function FreeHero({
  free,
  trail,
  from,
  income,
}: {
  free: {
    amount: string;
    balance: string;
    until: string;
    perDay: string | null;
    days: number;
    lines: readonly FreeLine[];
  };
  trail: readonly TrailStep[];
  from: string;
  income: { date: string; name: string } | null;
}) {
  const t = useTranslations("Home");
  const planning = useTranslations("Planning");
  const format = useFormatter();
  const day = useDayMonth();
  const invoice = useInvoiceTitle();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  const money = useMoney();
  const nameOf = (line: FreeLine) =>
    line.count > 1
      ? t(`due_${line.kind as "invoice"}`, { count: line.count })
      : line.kind === "invoice"
        ? invoice(line.institutionId)
        : line.kind === "reserved"
          ? t("reserved")
          : (line.name ?? t("due_pending", { count: 1 }));
  const hrefOf = (line: FreeLine) =>
    line.kind === "invoice" && line.refId
      ? `/app/cards/${line.refId}`
      : line.kind === "pending" && line.refId
        ? `/app/accounts/${line.refId}`
        : areas[line.kind];
  return (
    <Anchor style={{ gap: spacing[3] }}>
      <View style={{ gap: 2 }}>
        <Text tone="muted-foreground" accessibilityRole="header">
          {planning("freeUntil", {
            date: format.dateTime(new Date(`${free.until}T12:00:00Z`), {
              day: "numeric",
              month: "long",
              timeZone: "UTC",
            }),
          })}
        </Text>
        <Money value={free.amount} tone="auto" size="total" weight="semibold" />
        {free.perDay !== null ? (
          <Text>
            {planning.rich("freePerDay", {
              days: free.days,
              amount: () => <Money key="amount" inline value={free.perDay} />,
            })}
          </Text>
        ) : (
          <Text tone="danger">
            {planning("freeNegative")}{" "}
            <Link href={appPath("/app/planning/projection")}>
              <Text tone="primary">{planning("freeProjection")}</Text>
            </Link>
          </Text>
        )}
      </View>
      <TrailChart
        zero
        label={t("trailLabel", { date: day(free.until) })}
        points={trailMarks(trail, {
          today: { label: t("today"), note: money(free.balance) },
          income: income && {
            date: income.date,
            label: income.name.length <= 18 ? income.name : t("income"),
          },
          detail,
        })}
        axis={axis(from, free.until)}
      />
      <View>
        <SumLine
          state="done"
          label={t("dailyAccounts")}
          value={free.balance}
          href="/app/accounts"
        />
        {free.lines.map((line) => (
          <SumLine
            key={line.key}
            state="plan"
            minus
            label={
              line.date
                ? t("nameOn", { name: nameOf(line), date: day(line.date) })
                : nameOf(line)
            }
            value={line.amount}
            href={hrefOf(line)}
          />
        ))}
        <SumTotal label={t("free")} value={free.amount} />
      </View>
    </Anchor>
  );
}
