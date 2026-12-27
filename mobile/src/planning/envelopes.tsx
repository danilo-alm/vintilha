import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import type { usePlanningPage } from "@/lib/entity-selectors";
import {
  envelopeProgress,
  envelopesTotals,
} from "@/modules/planning/read-models/planning";
import { appPath } from "~/navigation";
import { ShareBar } from "~/ui/charts";
import { Help } from "~/ui/help";
import { LabelIcon } from "~/ui/icon";
import { Anchor, Badge, Button, Notice, Panel, Row } from "~/ui/layout";
import { SumLine } from "~/ui/sum";
import { Money, Text, useMasked } from "~/ui/text";
import { Archived, Expandable, Facts, isZero, SmallButton } from "./parts";

type EnvelopesView = NonNullable<
  ReturnType<typeof usePlanningPage<"envelopes">>["data"]
>;

export function Envelopes({ view }: { view: EnvelopesView }) {
  const x = useTranslations("PlanningExtras");
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const router = useRouter();
  const totals = envelopesTotals(view);
  const open = (step: string, params: Record<string, string> = {}) =>
    router.push({
      pathname: `/sheet/planning/envelopes/${step}`,
      params: { month: view.month, ...params },
    } as never);
  const first = view.items.length === 0;
  return (
    <>
      <Anchor>
        <View style={{ gap: spacing[2] }}>
          <View style={styles.pair}>
            <Text tone="muted-foreground">{p("noDestination")}</Text>
            <Help label={p("noDestination")}>{x("toAssignNote")}</Help>
          </View>
          <Money
            size="total"
            weight="semibold"
            tone="auto"
            value={view.unassigned?.amount ?? null}
          />
          <Origin money={view.unassigned} />
          {!first && totals.overAssigned && (
            <Notice tone="warning">{x("toAssignNegative")}</Notice>
          )}
          {first ? (
            <>
              <Text tone="muted-foreground">{p("envelopeWhat")}</Text>
              <Button
                title={p("envelopeFirst")}
                style={{ marginTop: spacing[2] }}
                onPress={() => open("new")}
              />
            </>
          ) : (
            <View style={styles.buttons}>
              <Button
                title={x("envelopeAllocate")}
                style={styles.button}
                onPress={() => open("distribute")}
              />
              {view.items.length > 1 && (
                <Button
                  variant="soft"
                  title={p("moveSubmit")}
                  style={styles.button}
                  onPress={() => open("move")}
                />
              )}
            </View>
          )}
        </View>
      </Anchor>
      {first && view.ideas.length > 0 && (
        <Panel title={p("envelopeIdeas")}>
          {view.ideas.map((one, index) => (
            <Row
              key={one.id}
              inset={false}
              last={index === view.ideas.length - 1}
              accessibilityLabel={p("envelopeFrom", { name: one.name })}
              lead={
                <LabelIcon
                  size={20}
                  icon={
                    view.categories.find(({ id }) => id === one.categoryId)
                      ?.icon ?? "tag"
                  }
                />
              }
              title={one.name}
              value={<Money weight="medium" value={one.limit} />}
              onPress={() => open("new", { idea: one.id })}
            />
          ))}
        </Panel>
      )}
      {!first && (
        <Panel title={x("methodEnvelopes")}>
          {view.items.map((item, index) => (
            <Envelope
              key={item.envelope.id}
              item={item}
              view={view}
              last={index === view.items.length - 1}
              onEdit={() => open(`${item.envelope.id}/edit`)}
              onAllocate={() => open("distribute", { id: item.envelope.id })}
            />
          ))}
        </Panel>
      )}
      <Archived
        title={x("envelopesArchived")}
        items={view.archived.map(({ id, name, version }) => ({
          id,
          name,
          label: t("restore"),
          url: `/api/planning/envelopes/${id}`,
          body: { action: "archive", version, archived: false },
        }))}
      />
    </>
  );
}

/** How today's money without a destination is reached: every part opens where it comes from. */
function Origin({ money }: { money: EnvelopesView["unassigned"] }) {
  const p = useTranslations("Plans");
  const router = useRouter();
  if (!money)
    return (
      <Button
        variant="soft"
        title={p("unassignedStart")}
        onPress={() => router.push(appPath("/app/accounts"))}
      />
    );
  return (
    <View>
      <SumLine
        state="done"
        label={p("accountsToday")}
        value={money.balance}
        href="/app/accounts"
      />
      {!isZero(money.reserved) && (
        <SumLine
          minus
          state="done"
          label={p("savedForGoals")}
          value={money.reserved}
          href="/app/planning/goals"
        />
      )}
      {!isZero(money.invoices) && (
        <SumLine
          minus
          state="plan"
          label={p("unassignedInvoices")}
          value={money.invoices}
          href="/app/cards"
        />
      )}
      {!isZero(money.envelopes) && (
        <SumLine
          minus
          state="done"
          label={p("unassignedEnvelopes")}
          value={money.envelopes}
        />
      )}
    </View>
  );
}

/** What is left in one envelope, and under it what it had and what already left. */
function Envelope({
  item: { envelope, result },
  view,
  last,
  onEdit,
  onAllocate,
}: {
  item: EnvelopesView["items"][number];
  view: EnvelopesView;
  last: boolean;
  onEdit: () => void;
  onAllocate: () => void;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const masked = useMasked();
  const { over, exceeded, left, had, percent } = envelopeProgress(result);
  const categories = envelope.categoryIds.flatMap(
    (id) => view.categories.find((one) => one.id === id) ?? [],
  );
  return (
    <Expandable
      last={last}
      content={() => (
        <>
          <Facts
            items={[
              {
                key: "carry",
                label: x("envelopeCarry"),
                value: (
                  <Money weight="medium" tone="auto" value={result.carry} />
                ),
              },
              {
                key: "assigned",
                label: x("envelopeAssigned"),
                value: <Money weight="medium" value={result.assigned} />,
              },
              {
                key: "categories",
                label: x("envelopeCategories"),
                wide: true,
                value: categories.length
                  ? format.list(categories.map(({ name }) => name))
                  : x("envelopeNoCategories"),
              },
            ]}
          />
          <View style={styles.actions}>
            <SmallButton title={t("edit")} onPress={onEdit} />
            <SmallButton
              variant="ghost"
              title={x("envelopeAllocate")}
              onPress={onAllocate}
            />
          </View>
        </>
      )}
    >
      <View style={styles.pair}>
        <LabelIcon size={20} icon={categories[0]?.icon ?? "tag"} />
        <Text
          weight="medium"
          numberOfLines={1}
          style={{ flex: 1, minWidth: 0 }}
        >
          {envelope.name}
        </Text>
        {over && <Badge tone="danger">{x("envelopeOver")}</Badge>}
        <Money
          weight="semibold"
          tone={over ? "danger" : "auto"}
          value={exceeded ?? result.available}
        />
      </View>
      <View
        accessible
        accessibilityLabel={`${x("envelopeUsage", { name: envelope.name })}: ${masked(`${percent}%`)}`}
      >
        <ShareBar
          size="lg"
          parts={[
            {
              key: over ? "over" : "left",
              share: over ? 100 : left,
              tone: over ? "danger" : "today",
            },
          ]}
        />
      </View>
      <Text size="small" tone="muted-foreground">
        {p.rich(over ? "envelopeBeyond" : "envelopeRest", {
          had: () => <Money key="had" inline value={had} />,
          spent: () => <Money key="spent" inline value={result.spent} />,
        })}
      </Text>
    </Expandable>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttons: { flexDirection: "row", gap: 8, marginTop: spacing[2] },
  button: { flex: 1, paddingHorizontal: spacing[2] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
