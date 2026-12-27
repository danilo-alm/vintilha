import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { radii, spacing } from "@/design/tokens";
import { AgendaIcon, ImportsIcon } from "@/components/icons";
import type { useReviewPage } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { holdsSeries } from "@/modules/planning/read-models/recurrence-answers";
import { useWrite } from "~/data/use-write";
import { openWeb } from "~/session/web";
import { Help } from "~/ui/help";
import { IconTile, InstitutionMark } from "~/ui/icon";
import { Button, Card, Notice, Row } from "~/ui/layout";
import { useColors } from "~/ui/preferences";
import { Money, Text } from "~/ui/text";

type Page = NonNullable<ReturnType<typeof useReviewPage>["data"]>;
export type ReviewItem = Page["groups"][number]["items"][number];
type Accounts = Page["accounts"];
type Entry = ReviewItem["entries"][number];

const Mark = ({ account }: { account: ReturnType<Accounts["get"]> }) => (
  <InstitutionMark
    institutionId={account?.institutionId}
    type={account?.type}
  />
);

/** What is decided on another page: the whole line opens it. */
export function ReviewRow({
  item,
  page: { accounts, openReconciliations },
  last,
}: {
  item: ReviewItem;
  page: Page;
  last: boolean;
}) {
  const t = useTranslations("Review");
  const day = useRecordDay();
  switch (item.type) {
    case "uncategorized": {
      const entry = item.entries[0];
      if (!entry) return null;
      const account = accounts.get(entry.accountId);
      return (
        <Row
          last={last}
          href={`/app/transactions/${entry.id}`}
          lead={<Mark account={account} />}
          title={entry.description || entry.payee || t("noDescription")}
          note={[day(entry.date), account?.nickname]
            .filter(Boolean)
            .join(" · ")}
          value={
            <Money
              value={entry.amount}
              currency={entry.currency}
              sign={entry.kind === "income" ? "plus" : "minus"}
              weight="semibold"
            />
          }
        />
      );
    }
    case "balance-difference": {
      const accountId = String(item.detail.accountId);
      const account = accounts.get(accountId);
      const date = day(String(item.detail.date));
      const { difference } = item.detail;
      const open = openReconciliations.get(accountId);
      const before = difference === null;
      return (
        <Row
          last={last}
          lead={<Mark account={account} />}
          title={account?.nickname ?? t("accountFallback")}
          note={
            <Text size="small" tone="muted-foreground">
              {before
                ? `${t("beforeReference", { count: Number(item.detail.movements ?? 0) })}. ${t("beforeReferenceStep", { date })}`
                : t("differenceOn", { date })}
            </Text>
          }
          value={
            before ? undefined : (
              <Money
                value={String(difference)}
                currency={account?.currency}
                weight="semibold"
                tone="warning"
              />
            )
          }
          {...(before
            ? { href: `/app/accounts/${accountId}` }
            : {
                onPress: () =>
                  openWeb(
                    open
                      ? `/app/reconciliation/${open}`
                      : `/app/reconciliation?accountId=${accountId}`,
                  ),
              })}
        />
      );
    }
    case "import-incomplete":
      return (
        <Row
          last={last}
          lead={<IconTile icon={ImportsIcon} tone="warning" />}
          title={String(item.detail.fileName)}
          note={t("importIncomplete", {
            count: Number(item.detail.rejected ?? 0),
          })}
          onPress={() => openWeb(`/app/imports/${item.detail.batchId}`)}
        />
      );
    default:
      return null;
  }
}

/** Closes the hypothesis until the data under it changes. Nothing else is touched. */
function useDecision(
  item: ReviewItem,
  /** Where it is closed, for what another area raised. */
  [url, body]: [string, unknown] = [
    "/api/review/dismiss",
    { key: item.key, signature: item.signature },
  ],
) {
  const write = useWrite();
  // Which of the two answers was given: only its own button shows the progress.
  const [dismissing, setDismissing] = useState(false);
  return {
    ...write,
    dismissing: write.pending && dismissing,
    send: (...request: Parameters<typeof write.send>) => {
      setDismissing(false);
      return write.send(...request);
    },
    dismiss: () => {
      setDismissing(true);
      void write.send(url, "POST", body);
    },
  };
}

function Decision({
  keep,
  act,
  write,
  onAct,
}: {
  keep: string;
  act?: string;
  write: ReturnType<typeof useDecision>;
  onAct?: () => void;
}) {
  const flow = useTranslations("LedgerFlow");
  return (
    <View style={{ gap: spacing[2] }}>
      {write.error && <Notice tone="danger">{flow(write.error)}</Notice>}
      <View style={{ flexDirection: "row", gap: spacing[2] }}>
        <Button
          variant="soft"
          title={keep}
          pending={write.dismissing}
          disabled={write.pending && !write.dismissing}
          onPress={write.dismiss}
          style={{ flex: 1, paddingHorizontal: 8 }}
        />
        {act && onAct && (
          <Button
            title={act}
            pending={write.pending && !write.dismissing}
            disabled={write.dismissing}
            onPress={onAct}
            style={{ flex: 1, paddingHorizontal: 8 }}
          />
        )}
      </View>
    </View>
  );
}

/** One of the entries the decision is about. */
function Side({
  entry,
  title,
  note,
  mark,
  value = false,
}: {
  entry: Entry;
  title: string;
  /** Before the rest, when it is what tells this one apart. */
  mark?: string;
  note: string;
  value?: boolean;
}) {
  const router = useRouter();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(`/transactions/${entry.id}` as never)}
      style={({ pressed }) => ({
        minHeight: 56,
        borderRadius: radii.lg,
        borderCurve: "continuous",
        paddingHorizontal: spacing[3],
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[3],
        backgroundColor: colors[pressed ? "outline" : "subtle"],
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text weight="medium" numberOfLines={1}>
          {title}
        </Text>
        <Text size="small" tone="muted-foreground">
          {mark && (
            <Text size="small" weight="semibold" tone="danger">
              {mark} ·{" "}
            </Text>
          )}
          {note}
        </Text>
      </View>
      {value && (
        <Money
          value={entry.amount}
          currency={entry.currency}
          weight="semibold"
          style={{ flexShrink: 0 }}
        />
      )}
    </Pressable>
  );
}

export function TransferCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const t = useTranslations("Review");
  const day = useRecordDay();
  const write = useDecision(item);
  const [outflow, inflow] = item.entries;
  if (!outflow || !inflow) return null;
  const side = (entry: Entry, label: string) => (
    <Side
      entry={entry}
      title={accounts.get(entry.accountId)?.nickname ?? label}
      note={[label, day(entry.date), entry.description]
        .filter(Boolean)
        .join(" · ")}
    />
  );
  return (
    <Card style={{ gap: spacing[3] }}>
      <View>
        <Money
          value={outflow.amount}
          currency={outflow.currency}
          size="title"
          weight="semibold"
        />
        <Text size="small" tone="muted-foreground">
          {t("transferApart", { days: Number(item.detail.daysApart ?? 0) })}
        </Text>
      </View>
      <View style={{ gap: spacing[2] }}>
        {side(outflow, t("transferFrom"))}
        {side(inflow, t("transferTo"))}
      </View>
      <Decision
        write={write}
        keep={t("transferDismiss")}
        act={t("transferLink")}
        onAct={() =>
          void write.send("/api/ledger/transfers", "POST", {
            outflowId: outflow.id,
            inflowId: inflow.id,
            outflowVersion: outflow.version,
            inflowVersion: inflow.version,
          })
        }
      />
    </Card>
  );
}

export function DuplicateCard({
  item,
  page: { accounts, origins },
}: {
  item: ReviewItem;
  page: Page;
}) {
  const t = useTranslations("Review");
  const mobile = useTranslations("Mobile");
  const day = useRecordDay();
  const write = useDecision(item);
  const merchant = item.detail.hypothesis === "merchant";
  const copy = item.entries.find((entry) => entry.id === item.detail.copyId);
  const title = t(merchant ? "duplicateMerchant" : "duplicateIngestion");
  return (
    <Card style={{ gap: spacing[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text size="heading" weight="semibold" style={{ flexShrink: 1 }}>
          {title}
        </Text>
        <Help label={title}>
          {t(merchant ? "duplicateMerchantNote" : "duplicateIngestionNote")}
        </Help>
      </View>
      {merchant && (
        <Notice tone="warning">{t("duplicateMerchantWarning")}</Notice>
      )}
      <View style={{ gap: spacing[2] }}>
        {item.entries.map((entry) => {
          const origin = origins.get(entry.id);
          return (
            <Side
              key={entry.id}
              value
              entry={entry}
              mark={entry === copy ? t("duplicateCopy") : undefined}
              title={entry.description || entry.payee || t("noDescription")}
              note={[
                // The origin first: it is what tells a repeated entry apart.
                origin && t(`origin_${origin}`),
                day(entry.date),
                accounts.get(entry.accountId)?.nickname,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          );
        })}
      </View>
      <Decision
        write={write}
        keep={t("duplicateKeep", { count: item.entries.length })}
        act={copy && t("duplicateDelete")}
        onAct={
          copy &&
          (() =>
            Alert.alert(
              t("duplicateDelete"),
              copy.description || copy.payee || t("noDescription"),
              [
                { text: mobile("close"), style: "cancel" },
                {
                  text: t("duplicateDelete"),
                  style: "destructive",
                  onPress: () =>
                    void write.send(
                      `/api/ledger/entries/${copy.id}`,
                      "DELETE",
                      { version: copy.version },
                    ),
                },
              ],
            ))
        }
      />
    </Card>
  );
}

/** Movements that seem to repeat: a new series, or nothing of the kind. */
export function RecurrenceCard({
  item,
  accounts,
}: {
  item: ReviewItem;
  accounts: Accounts;
}) {
  const p = useTranslations("Plans");
  const x = useTranslations("PlanningExtras");
  const router = useRouter();
  const suggestion = String(item.detail.suggestion);
  const write = useDecision(item, [
    "/api/planning/suggestions",
    { key: suggestion, signature: item.signature },
  ]);
  const account = accounts.get(String(item.detail.accountId));
  return (
    <Card style={{ gap: spacing[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <IconTile icon={AgendaIcon} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text weight="semibold">{String(item.detail.name)}</Text>
          <Text size="small" tone="muted-foreground">
            {p("suggestionDetail", {
              count: Number(item.detail.count ?? 0),
              day: Number(item.detail.dayOfMonth ?? 0),
            })}
          </Text>
        </View>
        <Money
          value={String(item.detail.amount)}
          currency={account?.currency}
          weight="semibold"
          style={{ flexShrink: 0 }}
        />
      </View>
      <Decision
        write={write}
        keep={x("insightDismiss")}
        act={
          account && holdsSeries(account) ? p("suggestionCreate") : undefined
        }
        onAct={() =>
          router.push({
            pathname: "/sheet/planning/recurrences/new",
            params: { suggestion },
          } as never)
        }
      />
    </Card>
  );
}
