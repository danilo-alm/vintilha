import { Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { usePayeeDetail } from "@/lib/entity-selectors";
import { formatMoney } from "@/lib/format-money";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";
import type {
  PayeeDetail,
  PayeeRecord,
} from "@/modules/transactions/read-models/payees";
import { appPath } from "~/navigation";
import { ColumnsChart, StateDot } from "~/ui/charts";
import { Panel } from "~/ui/layout";
import { Money, Text } from "~/ui/text";

export const recordHref = (record: PayeeRecord) =>
  record.source === "charge"
    ? `/app/cards/${record.placeId}/charges/${record.id}`
    : `/app/transactions/${record.id}`;

/** The money with one payee, month by month; both ways only when it went both ways. */
export function PayeeColumns({
  payee,
}: {
  payee: Pick<PayeeDetail, "name" | "columns" | "figures">;
}) {
  const t = useTranslations("Payees");
  const locale = useLocale();
  const monthName = useMonthName();
  const sides = (["spent", "received"] as const).filter((side) =>
    payee.figures.some((figure) => figure === side),
  );
  if (payee.columns.length < 2 || !sides.length) return null;
  return (
    <ColumnsChart
      height={180}
      barWidth={sides.length > 1 ? 12 : 20}
      fills={sides.map((side) =>
        side === "received"
          ? "chart-income"
          : sides.length > 1
            ? "chart-expense"
            : "trail",
      )}
      label={t("chart", { name: payee.name })}
      columns={payee.columns.map((column, index) => ({
        key: column.month,
        label: monthName(column.month, "short"),
        values: sides.map((side) => column[side]),
        current: index === payee.columns.length - 1,
        name: `${monthName(column.month)}: ${sides
          .map((side) => `${t(side)} ${formatMoney(column[side], locale)}`)
          .join(", ")}`,
      }))}
    />
  );
}

const latest = 6;

/** The other times with whoever a record names: how much by month and the latest ones. */
export function PayeeCard({
  name,
  except,
}: {
  name: string;
  /** The record on the screen, and the ones it already shows elsewhere. */
  except: readonly string[];
}) {
  const t = useTranslations("Payees");
  const router = useRouter();
  const monthName = useMonthName();
  const recordDay = useRecordDay();
  const payee = usePayeeDetail(name).data?.payee;
  const others = payee?.records.filter(({ id }) => !except.includes(id));
  if (!payee || !others?.length) return null;
  return (
    <Panel
      title={t("with", { name: payee.name })}
      href={payeeHref(payee.name)}
      action={t("seeAll", { count: payee.records.length })}
    >
      {payee.times > 0 && (
        <Text tone="muted-foreground" style={{ marginBottom: 10 }}>
          {t.rich("sinceMonth", {
            amount: () => (
              <Money key="amount" inline value={payee[payee.main]} />
            ),
            month: monthName(payee.since),
          })}
        </Text>
      )}
      <PayeeColumns payee={payee} />
      {others.slice(0, latest).map((record) => (
        <Pressable
          key={`${record.source}-${record.id}`}
          accessible
          accessibilityRole="link"
          onPress={() => router.push(appPath(recordHref(record)))}
          style={({ pressed }) => [
            {
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            },
            pressed && { opacity: 0.6 },
          ]}
        >
          <StateDot size={8} state={record.pending ? "plan" : "done"} />
          <View style={{ flex: 1 }}>
            <Text>{recordDay(record.date)}</Text>
          </View>
          <Money
            weight="semibold"
            signed
            value={record.value ?? record.amount}
            currency={record.value === null ? record.currency : "BRL"}
          />
        </Pressable>
      ))}
    </Panel>
  );
}
