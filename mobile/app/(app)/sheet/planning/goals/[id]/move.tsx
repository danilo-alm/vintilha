import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { movementReading } from "@/modules/planning/read-models/goal-answers";
import { useWrite } from "~/data/use-write";
import {
  BigMoney,
  DateField,
  FieldGroup,
  FieldRow,
  Segmented,
  TextField,
} from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import type { GoalsData } from "~/planning/goal-fields";
import {
  accountOption,
  isZero,
  SheetWaiting,
  SmallButton,
} from "~/planning/parts";
import { useGoal } from "~/planning/use-goal";
import { GoalTrail } from "~/ui/charts";
import { Card } from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";

/** Money set aside for a goal, or taken back. */
export default function MoveGoal() {
  const t = useTranslations("Planning");
  const { data, item, failed } = useGoal();
  if (!data || !item)
    return (
      <SheetWaiting
        title={t("contributeShort")}
        loading={!data}
        failed={failed}
      />
    );
  return <Movement data={data} item={item} />;
}

function Movement({
  data,
  item: { goal, progress },
}: {
  data: GoalsData;
  item: GoalsData["view"]["items"][number];
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const router = useRouter();
  const money = useMoney();
  const { pending, error, send } = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const [mode, setMode] = useState<"reserve" | "take">("reserve");
  const [value, setValue] = useState("");
  const [date, setDate] = useState(data.view.today);
  const [note, setNote] = useState("");
  const [refused, setRefused] = useState(false);
  const account = data.accounts.find(({ id }) => id === goal.accountId);
  const free =
    data.view.allocations.find((one) => one.accountId === goal.accountId)
      ?.free ?? null;
  const reading = movementReading(value, mode, progress, free);
  const monthly = isZero(progress.monthlyNeeded)
    ? null
    : progress.monthlyNeeded;
  const problem = reading.short
    ? p.markup("shortAccount", { amount: () => money(free) })
    : reading.beyond
      ? p.markup("beyondGoal", { amount: () => money(progress.reserved) })
      : refused && !reading.signed
        ? cards("amountError")
        : null;
  return (
    <Sheet
      title={goal.name}
      saving={pending}
      error={error}
      onSave={async () => {
        if (!reading.signed || reading.short || reading.beyond)
          return setRefused(true);
        if (
          await send(`/api/planning/goals/${goal.id}`, "PATCH", {
            action: "contribute",
            version: goal.version,
            requestId,
            date,
            amount: reading.signed,
            note: note.trim(),
          })
        )
          router.back();
      }}
    >
      <Segmented
        label={t("contributeShort")}
        options={[
          { value: "reserve", label: p("reserve") },
          { value: "take", label: p("take") },
        ]}
        value={mode}
        onChange={setMode}
      />
      <View style={{ gap: spacing[2] }}>
        <BigMoney
          label={p("howMuch")}
          value={value}
          onChange={setValue}
          error={problem}
        />
        {mode === "reserve" && monthly && (
          <View style={{ alignItems: "center" }}>
            <SmallButton
              title={p("useMonthly")}
              onPress={() => setValue(monthly)}
            />
          </View>
        )}
      </View>
      {reading.percent !== null && !reading.beyond && (
        <Card style={{ gap: spacing[2], paddingVertical: spacing[3] }}>
          <GoalTrail
            // A refused value goes nowhere: the trail stays where the goal is.
            percent={reading.short ? (progress.percent ?? 0) : reading.percent}
            label={t("goalProgress", { name: goal.name })}
          />
          <Text tone="muted-foreground" accessibilityLiveRegion="polite">
            {p.rich("goesTo", {
              amount: () => (
                <Money
                  key="amount"
                  inline
                  weight="semibold"
                  tone="foreground"
                  value={reading.short ? progress.reserved : reading.after}
                />
              ),
              target: () => (
                <Money key="target" inline value={progress.target} />
              ),
            })}
          </Text>
        </Card>
      )}
      <FieldGroup note={p("onlyMarks")}>
        {account && (
          <FieldRow label={p("inAccount")}>
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: 8,
              }}
            >
              {accountOption(account).mark}
              <Text size="field" numberOfLines={1} style={{ flexShrink: 1 }}>
                {account.nickname}
              </Text>
            </View>
          </FieldRow>
        )}
        <DateField label={t("date")} value={date} onChange={setDate} />
        <TextField
          label={p("note")}
          placeholder={p("optional")}
          maxLength={200}
          value={note}
          onChangeText={setNote}
        />
      </FieldGroup>
    </Sheet>
  );
}
