import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import {
  BalanceIcon,
  IncomeIcon,
  InvoiceIcon,
  TransactionsIcon,
} from "@/components/icons";
import { spacing } from "@/design/tokens";
import type { AccountView } from "@/modules/accounts/domain/account";
import { defaultLabelIcon } from "@/modules/transactions/domain/label-icon";
import type { EntryView, Label } from "@/modules/transactions/domain/ledger";
import type { ledgerRows } from "@/modules/transactions/read-models/ledger-rows";
import { Icon, labelIconOf, Sign } from "~/ui/icon";
import { Badge } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type RowEntry = Pick<
  EntryView,
  | "id"
  | "kind"
  | "amount"
  | "currency"
  | "accountId"
  | "destinationAccountId"
  | "date"
  | "destinationDate"
  | "destinationAmount"
  | "destinationCurrency"
  | "description"
  | "payee"
  | "categoryId"
  | "status"
  | "direction"
> & {
  splits?:
    Pick<NonNullable<EntryView["splits"]>[number], "categoryId">[] | null;
  cardPayment?: EntryView["cardPayment"] | boolean;
  reconciliationId?: EntryView["reconciliationId"] | boolean;
};
export type LedgerRow = ReturnType<typeof ledgerRows<RowEntry>>[number];
type Accounts = ReadonlyMap<string, Pick<AccountView, "nickname">>;
type Labels = ReadonlyMap<string, Pick<Label, "name" | "type" | "icon">>;

/**
 * One movement: what it was, where it belongs and how much. The day is written once, in the margin,
 * on the first row of each day.
 */
export function EntryRow({
  row,
  accounts,
  labels,
  contextAccountId,
  first = false,
  onLongPress,
}: {
  row: LedgerRow;
  accounts: Accounts;
  labels: Labels;
  /** Inside one account's page the account itself is not repeated on every row. */
  contextAccountId?: string;
  first?: boolean;
  onLongPress?: () => void;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const format = useFormatter();
  const colors = useColors();
  const router = useRouter();
  const { entry, date } = row;
  const transfer = entry.kind === "transfer" && !entry.cardPayment;
  const moved = entry.kind === "adjustment" || entry.kind === "reimbursement";
  const divided = Boolean(entry.splits?.length);
  const category = entry.categoryId ? labels.get(entry.categoryId) : undefined;
  const missing =
    !transfer &&
    !moved &&
    !entry.cardPayment &&
    (divided
      ? entry.splits!.some((split) => split.categoryId === null)
      : !category);
  const icon = transfer
    ? TransactionsIcon
    : entry.cardPayment
      ? InvoiceIcon
      : moved
        ? BalanceIcon
        : category
          ? labelIconOf(category.icon ?? defaultLabelIcon(category.type))
          : entry.kind === "income"
            ? IncomeIcon
            : labelIconOf("uncategorized");
  const classification = entry.cardPayment
    ? t("cardPaymentLabel")
    : moved
      ? x("kindWithDirection", {
          kind: t(`kindOne_${entry.kind}`),
          direction: x(
            entry.direction === "out" ? "directionOut" : "directionIn",
          ),
        })
      : divided
        ? x("splitInto", { count: entry.splits!.length })
        : (category?.name ?? t("uncategorized"));
  const name = (id: string | null) =>
    (id && accounts.get(id)?.nickname) || null;
  const from = name(entry.accountId);
  const to = name(entry.destinationAccountId);
  const route = !transfer
    ? null
    : contextAccountId && entry.accountId !== contextAccountId
      ? from && x("transferFrom", { from })
      : to
        ? x("transferTo", { to })
        : from;
  const payee =
    entry.payee && entry.payee !== entry.description ? entry.payee : null;
  const part = (options: Record<string, string>) =>
    format
      .dateTime(new Date(`${date}T12:00:00Z`), { ...options, timeZone: "UTC" })
      .replace(".", "");
  return (
    <Pressable
      accessible
      accessibilityRole="link"
      onPress={() => router.push(`/transactions/${entry.id}`)}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.subtle },
      ]}
    >
      <View style={styles.date}>
        {row.opensDay && (
          <>
            <Text size="heading" weight="semibold">
              {String(Number(date.slice(8)))}
            </Text>
            <Text size="caption" tone="muted-foreground">
              {part({ month: "short" })}
            </Text>
          </>
        )}
      </View>
      <View
        style={[
          styles.body,
          !first && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.divider,
          },
        ]}
      >
        {divided && !transfer && !moved ? (
          <Sign
            name={{ ios: "arrow.triangle.branch", android: "call_split" }}
            size={20}
            tone={missing ? "warning" : "muted-foreground"}
          />
        ) : (
          <Icon as={icon} tone={missing ? "warning" : "muted-foreground"} />
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <View style={styles.title}>
            <Text weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
              {entry.description}
            </Text>
            {entry.status === "pending" && (
              <Badge tone="warning">{t("pending")}</Badge>
            )}
            {!!entry.reconciliationId && (
              <Sign
                name={{ ios: "checkmark.shield", android: "verified_user" }}
                size={14}
                tone="success"
              />
            )}
          </View>
          <Text
            size="small"
            numberOfLines={1}
            weight={missing ? "medium" : "regular"}
            tone={missing ? "warning" : "muted-foreground"}
          >
            {route ?? (missing || !payee ? classification : payee)}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end", flexShrink: 0 }}>
          <Money
            weight={row.neutral ? "medium" : "semibold"}
            value={row.value}
            currency={row.currency}
            signed={!row.neutral}
            tone={
              row.neutral
                ? "muted-foreground"
                : entry.kind === "income"
                  ? "success"
                  : undefined
            }
          />
          {row.original && (
            <Money
              size="caption"
              tone="muted-foreground"
              value={row.original.value}
              currency={row.original.currency}
            />
          )}
          {row.withoutRate && (
            <Text size="caption" tone="warning" weight="medium">
              {x("noRate")}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingHorizontal: spacing[4] },
  date: { width: 38, paddingTop: 9 },
  body: {
    flex: 1,
    minHeight: 58,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing[3],
  },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
});
