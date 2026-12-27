import { useState } from "react";
import { Pressable, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import {
  termsCycles,
  type TermsImpactRow,
  type useTermsPreview,
} from "@/modules/cards/components/terms-preview";
import { FieldGroup, SelectField } from "~/forms/fields";
import { Notice } from "~/ui/layout";
import { Text } from "~/ui/text";
import { useWholeMonth } from "./parts";

/** Before and after of each known statement, only while the closing or due day differs. */
export function TermsReview({
  cycles,
  current,
  fromCycle,
  onFromCycle,
  preview,
  blocked,
}: {
  cycles: readonly string[];
  /** Cycle in progress today. */
  current: string;
  fromCycle: string;
  onFromCycle: (cycle: string) => void;
  preview: ReturnType<typeof useTermsPreview>;
  /** The person tried to save before the preview was there. */
  blocked: boolean;
}) {
  const t = useTranslations("CardsExtras");
  const month = useWholeMonth();
  const [open, setOpen] = useState(false);
  const { invoices, failed, retry } = preview;
  const changed =
    invoices?.filter((row) => row.changes && !row.preserved) ?? [];
  const preserved = invoices?.filter((row) => row.preserved) ?? [];
  return (
    <View style={{ gap: spacing[3] }}>
      <FieldGroup title={t("termsTitle")} note={t("termsNote")}>
        <SelectField
          label={t("termsFrom")}
          value={fromCycle}
          onChange={onFromCycle}
          options={termsCycles(cycles, current, fromCycle).map((cycle) => ({
            value: cycle,
            label:
              cycle === current
                ? t("termsCurrent", { month: month(cycle) })
                : month(cycle),
          }))}
        />
      </FieldGroup>
      {fromCycle < current && (
        <Notice tone="warning">{t("termsPastWarning")}</Notice>
      )}
      {failed ? (
        <Notice
          tone={blocked ? "danger" : "warning"}
          action={{ title: t("termsRetry"), onPress: retry }}
        >
          {t("termsFailed")}
        </Notice>
      ) : !invoices ? (
        <Text size="small" tone="muted-foreground" style={inset}>
          {t("termsLoading")}
        </Text>
      ) : (
        <View style={[inset, { gap: spacing[2] }]}>
          <Text weight="semibold">
            {changed.length > 0
              ? t("termsChangedCount", { count: changed.length })
              : t("termsNoneChanged")}
          </Text>
          {changed.map((row) => (
            <Impact key={row.cycle} row={row} />
          ))}
          {preserved.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() => setOpen(!open)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text weight="semibold" tone="primary">
                {t("termsPreservedCount", { count: preserved.length })}
              </Text>
            </Pressable>
          )}
          {open && preserved.map((row) => <Impact key={row.cycle} row={row} />)}
          <Text size="small" tone="muted-foreground">
            {t("termsItemsStay")}
          </Text>
        </View>
      )}
    </View>
  );
}

const inset = { paddingHorizontal: spacing[4] };

function Impact({ row }: { row: TermsImpactRow }) {
  const t = useTranslations("CardsExtras");
  const format = useFormatter();
  const month = useWholeMonth();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const pair = (from: string, to: string) =>
    row.preserved || from === to ? day(from) : `${day(from)} → ${day(to)}`;
  const read = (from: string, to: string) =>
    row.preserved || from === to
      ? day(from)
      : `${day(from)} ${t("termsChangedTo")} ${day(to)}`;
  return (
    <View
      accessible
      accessibilityLabel={`${month(row.cycle)}. ${t("termsClosing")}: ${read(row.closing, row.newClosing)}. ${t("termsDue")}: ${read(row.due, row.newDue)}`}
    >
      <Text weight="medium">{month(row.cycle)}</Text>
      <Text size="small" tone="muted-foreground">
        {t("termsClosing")}: {pair(row.closing, row.newClosing)}
      </Text>
      <Text size="small" tone="muted-foreground">
        {t("termsDue")}: {pair(row.due, row.newDue)}
      </Text>
    </View>
  );
}
