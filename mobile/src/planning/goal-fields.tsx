import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useSpendingFacts, type usePlanningPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { goalKinds } from "@/modules/planning/domain/goal";
import {
  categoryAverages,
  essentialsOf,
  goalDetailsOf,
  goalProblems,
  goalReading,
  isEmergency,
  usualDeadlines,
  type goalAnswers,
} from "@/modules/planning/read-models/goal-answers";
import {
  BigMoney,
  FieldGroup,
  MoneyField,
  SelectField,
  TextField,
} from "~/forms/fields";
import { OptionalDateField, type useAnswers } from "~/forms/record";
import { GoalTrail } from "~/ui/charts";
import { LabelIcon } from "~/ui/icon";
import { Card } from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";
import { MultiSelectField } from "./multi-select";
import { accountOption, categoryOptions, Chips, SmallButton } from "./parts";

export type GoalsData = NonNullable<
  ReturnType<typeof usePlanningPage<"goals">>["data"]
>;
export type GoalAnswers = ReturnType<typeof goalAnswers>;
const usualMonths = ["3", "6", "12"];

/** An emergency reserve needs no name of its own. */
export function useGoalForm() {
  const t = useTranslations("Planning");
  const detailsOf = (answers: GoalAnswers) =>
    goalDetailsOf(answers, isEmergency(answers) ? t("kind_emergency") : "");
  return {
    detailsOf,
    problemsOf: (answers: GoalAnswers) => goalProblems(detailsOf(answers)),
  };
}

/** Everything a goal says about itself; what it is for decides which questions there are. */
export function GoalFields({
  form: { values, set, bad },
  data,
  editing = false,
}: {
  form: ReturnType<typeof useAnswers<GoalAnswers>>;
  data: Pick<GoalsData, "accounts" | "categories">;
  /** What it is for can still change. */
  editing?: boolean;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const p = useTranslations("Plans");
  const { today } = useSpendingFacts();
  const emergency = isEmergency(values);
  const provision = values.kind === "provision";
  const accounts = data.accounts.filter(
    ({ id, archived }) => !archived || id === values.accountId,
  );
  const deadlines = usualDeadlines(today);
  return (
    <>
      {emergency ? (
        <Reserve values={values} set={set} bad={bad} data={data} />
      ) : (
        <BigMoney
          label={p("howMuchNeeded")}
          value={values.target}
          autoFocus={!editing}
          onChange={(target) => set({ target })}
          error={bad("target", x("amountError"))}
        />
      )}
      <FieldGroup>
        <TextField
          label={t("name")}
          maxLength={80}
          autoComplete="off"
          placeholder={emergency ? t("kind_emergency") : undefined}
          value={values.name}
          onChangeText={(name) => set({ name })}
          error={bad("name", x("nameError"))}
        />
        {editing && (
          <SelectField
            label={t("goalKind")}
            options={goalKinds.map((kind) => ({
              value: kind,
              label: t(`kind_${kind}`),
            }))}
            value={values.kind}
            onChange={(kind) => set({ kind })}
          />
        )}
      </FieldGroup>
      <View style={{ gap: spacing[2] }}>
        <Chips
          label={p(provision ? "dueWhen" : "untilWhen")}
          options={deadlines.map(({ months, date }) => ({
            value: date,
            label: x("inMonths", { count: months }),
          }))}
          value={values.deadline}
          onChange={(deadline) => set({ deadline })}
        />
        <FieldGroup>
          <OptionalDateField
            label={p(provision ? "dueWhen" : "untilWhen")}
            value={values.deadline}
            start={deadlines[1]!.date}
            onChange={(deadline) => set({ deadline })}
            error={bad("deadline", x("deadlineError"))}
          />
        </FieldGroup>
      </View>
      {!emergency && <GoalFigure values={values} />}
      <FieldGroup note={t("reserveAccountHint")}>
        {provision && (
          <SelectField
            label={t("category")}
            options={[
              { value: "", label: t("none") },
              ...categoryOptions(data.categories),
            ]}
            value={values.categoryId}
            onChange={(categoryId) => set({ categoryId })}
          />
        )}
        <SelectField
          label={t("priority")}
          options={(["1", "2", "3"] as const).map((value) => ({
            value,
            label: t(`priority_${value}`),
          }))}
          value={values.priority}
          onChange={(priority) => set({ priority })}
        />
        <SelectField
          label={p("staysIn")}
          options={[
            { value: "", label: t("none") },
            ...accounts.map(accountOption),
          ]}
          value={values.accountId}
          onChange={(accountId) => set({ accountId })}
        />
      </FieldGroup>
    </>
  );
}

/** How many months to keep and what one month costs: the reserve as a sum that closes. */
function Reserve({
  values,
  set,
  bad,
  data,
}: Pick<
  ReturnType<typeof useAnswers<GoalAnswers>>,
  "values" | "set" | "bad"
> & {
  data: Pick<GoalsData, "categories">;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const money = useMoney();
  const { entries, today } = useSpendingFacts();
  const { categories } = data;
  const [other, setOther] = useState(
    !!values.emergencyMonths && !usualMonths.includes(values.emergencyMonths),
  );
  const [typing, setTyping] = useState(
    !!values.essentialMonthly || categories.length === 0,
  );
  const { emergency, target } = goalReading(values, entries, today);
  const chosen = essentialsOf(values);
  const missing =
    bad("essentialCategoryIds", x("essentialsError")) ??
    bad("essentialMonthly", x("essentialsError"));
  return (
    <>
      <View style={{ gap: spacing[2] }}>
        <Text weight="semibold" style={{ paddingHorizontal: spacing[4] }}>
          {x("monthsQuestion")}
        </Text>
        <Chips
          label={x("monthsQuestion")}
          options={[
            ...usualMonths.map((months) => ({
              value: months,
              label: x("months", { count: Number(months) }),
            })),
            { value: "other", label: x("otherMonths") },
          ]}
          value={other ? "other" : values.emergencyMonths}
          onChange={(months) => {
            setOther(months === "other");
            set({ emergencyMonths: months === "other" ? "" : months });
          }}
        />
        {other ? (
          <FieldGroup>
            <TextField
              label={t("emergencyMonths")}
              keyboardType="number-pad"
              maxLength={2}
              value={values.emergencyMonths}
              onChangeText={(emergencyMonths) => set({ emergencyMonths })}
              error={bad("emergencyMonths", x("monthsError"))}
            />
          </FieldGroup>
        ) : (
          bad("emergencyMonths", x("monthsError")) && (
            <Text
              size="small"
              tone="danger"
              style={{ paddingHorizontal: spacing[4] }}
            >
              {x("monthsError")}
            </Text>
          )
        )}
      </View>
      <View style={{ gap: spacing[2] }}>
        <FieldGroup title={x("essentialsQuestion")}>
          {typing ? (
            <MoneyField
              label={x("manualLabel")}
              value={values.essentialMonthly}
              onChange={(essentialMonthly) => set({ essentialMonthly })}
              error={missing && x("amountError")}
            />
          ) : (
            <MultiSelectField
              label={t("essentialCategories")}
              options={categoryAverages(categories, entries, today).map(
                ({ id, name, icon, average }) => ({
                  value: id,
                  label: name,
                  note: average ? money(average) : undefined,
                  mark: <LabelIcon icon={icon} size={20} />,
                }),
              )}
              values={chosen}
              onChange={(ids) => set({ essentialCategoryIds: ids.join("|") })}
            />
          )}
        </FieldGroup>
        {!typing && missing && (
          <Text
            size="small"
            tone="danger"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {missing}
          </Text>
        )}
        {categories.length > 0 && (
          <View style={{ flexDirection: "row" }}>
            <SmallButton
              variant="ghost"
              title={x(typing ? "useCategories" : "typeAmount")}
              onPress={() => {
                set(
                  typing
                    ? { essentialMonthly: "" }
                    : { essentialCategoryIds: "" },
                );
                setTyping(!typing);
              }}
            />
          </View>
        )}
      </View>
      {emergency && target ? (
        <Card style={{ gap: 6, paddingVertical: spacing[3] }}>
          <Line label={x("oneMonth")}>
            <Money value={emergency.monthlyBase} />
          </Line>
          <Line label={x("monthsKept")}>
            <Text>{`× ${values.emergencyMonths}`}</Text>
          </Line>
          <Line strong label={x("reserve")}>
            <Money size="heading" weight="semibold" value={target} />
          </Line>
        </Card>
      ) : (
        chosen.length > 0 &&
        !!values.emergencyMonths && (
          <Text
            size="small"
            tone="muted-foreground"
            style={{ paddingHorizontal: spacing[4] }}
          >
            {x("noAverage")}
          </Text>
        )
      )}
    </>
  );
}

function Line({
  label,
  strong = false,
  children,
}: {
  label: string;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 12,
      }}
    >
      <Text
        weight={strong ? "semibold" : "regular"}
        tone={strong ? "foreground" : "muted-foreground"}
        style={{ flex: 1 }}
      >
        {label}
      </Text>
      {children}
    </View>
  );
}

/** The way to the target: today, how much a month and the day it ends. */
function GoalFigure({ values }: { values: GoalAnswers }) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const p = useTranslations("Plans");
  const day = useDayMonth();
  const { entries, today } = useSpendingFacts();
  const { target, monthlyNeeded } = goalReading(values, entries, today);
  if (!target) return null;
  return (
    <Card style={{ gap: spacing[2], paddingVertical: spacing[3] }}>
      <GoalTrail percent={0} label={t("goalProgress", { name: values.name })} />
      {monthlyNeeded ? (
        <View
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <Text size="small" tone="muted-foreground">
            {p("todayLower")}
          </Text>
          <Text size="small" weight="semibold">
            {p.rich("perMonth", {
              amount: () => <Money key="amount" inline value={monthlyNeeded} />,
            })}
          </Text>
          <Text size="small" tone="muted-foreground">
            {day(values.deadline)}
          </Text>
        </View>
      ) : (
        <Text size="small" tone="muted-foreground">
          {x.rich(values.deadline ? "pastDeadline" : "openEnded", {
            target: () => <Money key="target" inline value={target} />,
          })}
        </Text>
      )}
    </Card>
  );
}
