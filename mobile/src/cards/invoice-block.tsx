import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { invoiceTone } from "@/modules/cards/components/invoice-status";
import {
  invoiceMoment,
  usualColumns,
} from "@/modules/cards/read-models/card-page";
import { invoiceFigures } from "@/modules/cards/read-models/cards";
import { appPath } from "~/navigation";
import { ColumnsChart, ShareBar } from "~/ui/charts";
import { Anchor, Badge, Button } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text, useMoney } from "~/ui/text";
import { LimitBar, type CardPage } from "./parts";

type ShownInvoice = CardPage["invoices"][number];
type Shown = {
  card: CardPage["card"];
  invoice: ShownInvoice;
  columns: readonly ShownInvoice[];
  limit: CardPage["limit"];
  today: string;
  onCycle: (cycle: string) => void;
};

/** The statement being read, among the ones before and after it: each column opens its own. */
export function InvoiceBlock(props: Shown) {
  return (
    <Anchor>
      <Figure {...props} />
      <Columns {...props} />
      <Actions {...props} />
      {props.limit && <Limit limit={props.limit} />}
    </Anchor>
  );
}

function Figure({ card, invoice, today }: Shown) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const overview = useTranslations("OverviewExtras");
  const day = useDayMonth();
  const monthName = useMonthName();
  const { financed, returning, financedTotal, returningTotal } =
    invoiceFigures(invoice);
  const paid = invoice.status === "paid";
  const { owed, late, dueToday } = invoiceMoment(invoice, {
    today,
    archived: card.archived,
  });
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: 8,
        }}
      >
        <Text tone="muted-foreground">
          {t("invoiceMonth", { month: monthName(invoice.cycle) })}
        </Text>
        {dueToday ? (
          <Badge tone="warning">{overview("dueToday")}</Badge>
        ) : (
          <Badge tone={invoiceTone[invoice.status]}>
            {t(`status_${invoice.status}`)}
          </Badge>
        )}
      </View>
      <Money
        size="total"
        weight="semibold"
        value={paid ? invoice.total : invoice.outstanding}
        tone="auto"
      />
      <Text
        weight={late ? "medium" : "regular"}
        tone={late ? "danger" : undefined}
      >
        {t("invoiceDates", {
          state: late
            ? "late"
            : paid
              ? "paid"
              : invoice.closing < today
                ? "closed"
                : "open",
          closing: day(invoice.closing),
          due: day(invoice.due),
        })}
      </Text>
      {/[1-9]/.test(invoice.paid) && owed && (
        <View style={{ marginTop: spacing[2], gap: 4 }}>
          <ShareBar
            size="sm"
            parts={[{ key: "paid", share: invoice.paidShare, tone: "success" }]}
          />
          <Text size="small" tone="muted-foreground">
            {t.rich("paidOf", {
              paid: () => <Money key="paid" inline value={invoice.paid} />,
              total: () => <Money key="total" inline value={invoice.total} />,
            })}
          </Text>
        </View>
      )}
      {financed.length > 0 && (
        <Text size="small" tone="muted-foreground">
          {extras("invoiceFinanced")} <Money inline value={financedTotal} />
        </Text>
      )}
      {returning.length > 0 && (
        <Text size="small" tone="muted-foreground">
          {extras("invoiceReturning")} <Money inline value={returningTotal} />
        </Text>
      )}
    </>
  );
}

function Columns({ invoice, columns, onCycle }: Shown) {
  const t = useTranslations("Cards");
  const monthName = useMonthName();
  const money = useMoney();
  if (columns.length < 2) return null;
  return (
    <View style={{ marginTop: spacing[4], gap: spacing[2] }}>
      <ColumnsChart
        label={t("invoicesChart")}
        fills={["trail"]}
        scale={false}
        height={132}
        barWidth={24}
        onSelect={onCycle}
        columns={columns.map((item) => ({
          key: item.cycle,
          label: monthName(item.cycle, "short"),
          values: [item.total],
          name: t("invoiceColumn", {
            month: monthName(item.cycle),
            amount: money(item.total, "BRL"),
            state: t(`status_${item.status}`),
          }),
          current: item.cycle === invoice.cycle,
          highlight: item.cycle === invoice.cycle,
          planned: item.status === "future" && item.cycle !== invoice.cycle,
        }))}
      />
      <Text size="small" tone="muted-foreground">
        {t(usualColumns(invoice, columns) ? "chartLegend" : "chartLegendAny")}
      </Text>
    </View>
  );
}

function Actions({ card, invoice, today }: Shown) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const router = useRouter();
  const { canPay, canFinance } = invoiceMoment(invoice, {
    today,
    archived: card.archived,
  });
  if (!canPay && !canFinance) return null;
  const open = (sheet: string) =>
    router.push(
      appPath(`/sheet/cards/${card.id}/${sheet}?cycle=${invoice.cycle}`),
    );
  // Two long names do not fit side by side on a phone: each takes its line.
  return (
    <View style={{ marginTop: spacing[4], gap: spacing[2] }}>
      {canPay && (
        <Button title={t("registerPayment")} onPress={() => open("pay")} />
      )}
      {canFinance && (
        <Button
          variant="ghost"
          title={extras("obligationAction")}
          onPress={() => open("financing")}
        />
      )}
    </View>
  );
}

function Limit({ limit }: { limit: NonNullable<CardPage["limit"]> }) {
  const colors = useColors();
  return (
    <View
      style={{
        marginTop: spacing[4],
        paddingTop: spacing[4],
        borderTopWidth: 1,
        borderTopColor: colors.divider,
      }}
    >
      <LimitBar estimate limit={limit} />
    </View>
  );
}
