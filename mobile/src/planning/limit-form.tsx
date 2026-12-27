import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { useFormatter, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { usePlanningPage, useSpendingFacts } from "@/lib/entity-selectors";
import { todayInBrazil } from "@/lib/brazil-date";
import { useMonthName } from "@/lib/use-day-month";
import { addMonths } from "@/modules/cards/domain/card";
import type { Budget } from "@/modules/planning/domain/budget";
import {
  budgetAnswers,
  budgetDetailsOf,
  budgetProblems,
} from "@/modules/planning/read-models/budget-answers";
import { limitReading } from "@/modules/planning/read-models/spending";
import { groupsFirst } from "@/modules/transactions/domain/categories";
import { useWrite } from "~/data/use-write";
import { BigMoney, FieldGroup, SelectField, TextField } from "~/forms/fields";
import { useAnswers } from "~/forms/record";
import { Sheet } from "~/forms/sheet";
import { LabelIcon } from "~/ui/icon";
import { Card } from "~/ui/layout";
import { Money, Text, useMoney } from "~/ui/text";
import { ActionRow, categoryOptions, Chips, SmallButton } from "./parts";

type LimitsView = NonNullable<
  ReturnType<typeof usePlanningPage<"budgets">>["data"]
>;
/** The answer that means everything: the empty text is a limit still without a subject. */
const everything = "all";
/** How far the first month of a limit may be from this one, to each side. */
const reach = 12;

/** What to limit and how much, over what it usually costs. */
export function LimitForm({
  view,
  budget,
  suggested,
}: {
  view: LimitsView;
  budget?: LimitsView["items"][number]["budget"];
  suggested?: string;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const monthName = useMonthName();
  const router = useRouter();
  const facts = useSpendingFacts();
  const saving = useWrite();
  const archiving = useWrite();
  const [requestId] = useState(() => crypto.randomUUID());
  const { categories } = view;
  const limited = view.items.map((item) => item.budget.categoryId);
  const now = todayInBrazil().slice(0, 7);
  const detailsOf = (values: ReturnType<typeof budgetAnswers>) => {
    const categoryId =
      values.categoryId === everything ? "" : values.categoryId;
    return budgetDetailsOf(
      { ...values, categoryId },
      categories.find(({ id }) => id === categoryId)?.name ?? t("overallName"),
    );
  };
  const { values, set, bad, ready } = useAnswers(
    () => ({
      ...budgetAnswers(now, budget),
      categoryId: budget
        ? (budget.categoryId ?? everything)
        : (suggested ?? ""),
    }),
    (one) => [
      ...budgetProblems(detailsOf(one)),
      ...(one.categoryId ? [] : ["categoryId"]),
    ],
  );
  const details = detailsOf(values);
  const free = groupsFirst(categories).filter(
    ({ id }) => !limited.includes(id),
  );
  const taken = categories.filter(({ id }) => limited.includes(id));
  const pick = (categoryId: string) => set({ categoryId });
  const reading = limitReading(
    {
      categoryId: details.categoryId,
      cardBase: details.cardBase,
    },
    values.limit,
    facts,
  );
  const months = Array.from({ length: reach * 2 + 1 }, (_, index) =>
    addMonths(now, index - reach),
  );
  if (!months.includes(values.startMonth)) months.unshift(values.startMonth);
  const url = "/api/planning/budgets";
  const save = async () => {
    if (!ready()) return;
    const saved = budget
      ? await saving.send(`${url}/${budget.id}`, "PATCH", {
          action: "edit",
          version: budget.version,
          details,
        })
      : await saving.create(url, details, requestId);
    if (saved) router.back();
  };
  return (
    <Sheet
      title={budget?.name ?? t("newBudget")}
      onSave={() => void save()}
      saving={saving.pending || archiving.pending}
      error={saving.error ?? archiving.error}
    >
      <BigMoney
        label={p("limitMonth")}
        value={values.limit}
        autoFocus={!budget && !!suggested}
        onChange={(limit) => set({ limit })}
        error={bad("limit", t("limitError"))}
      />
      <View style={{ gap: spacing[2] }}>
        {!budget && free.length > 0 && (
          <Chips
            label={p("limitWhat")}
            options={free
              .slice(0, 3)
              .map(({ id, name }) => ({ value: id, label: name }))}
            value={values.categoryId}
            onChange={pick}
          />
        )}
        <FieldGroup
          note={
            !budget && taken.length > 0
              ? p("alreadyHave", {
                  count: taken.length,
                  names: format.list(taken.map(({ name }) => name)),
                })
              : undefined
          }
        >
          <SelectField
            label={budget ? t("budgetCategory") : p("limitWhat")}
            options={[
              ...(limited.includes(null) && budget?.categoryId !== null
                ? []
                : [{ value: everything, label: t("overall") }]),
              ...(budget
                ? categoryOptions(categories)
                : free.map(({ id, name, icon }) => ({
                    value: id,
                    label: name,
                    mark: <LabelIcon icon={icon} size={20} />,
                  }))),
            ]}
            value={values.categoryId || null}
            onChange={pick}
            error={bad("categoryId", p("limitWhatError"))}
          />
        </FieldGroup>
      </View>
      {!!values.categoryId && (
        <Usual
          average={reading.average}
          over={reading.limit === null ? null : reading.over}
          onUse={(limit) => set({ limit })}
        />
      )}
      <FieldGroup title={p("limitDetails")} note={t("cardBaseHint")}>
        <TextField
          label={t("name")}
          maxLength={80}
          autoComplete="off"
          placeholder={details.name}
          value={values.name}
          onChangeText={(name) => set({ name })}
        />
        <SelectField
          label={t("startMonth")}
          options={months.map((month) => ({
            value: month,
            label: monthName(month),
          }))}
          value={values.startMonth}
          onChange={(startMonth) => set({ startMonth })}
        />
        <SelectField
          label={t("carryOver")}
          options={[
            { value: "reset", label: t("carryNo") },
            { value: "carry", label: t("carryYes") },
          ]}
          value={values.carryOver}
          onChange={(carryOver) => set({ carryOver })}
        />
        <TextField
          label={t("alertPercent")}
          keyboardType="number-pad"
          maxLength={3}
          value={values.alertPercent}
          onChangeText={(alertPercent) => set({ alertPercent })}
          error={bad("alertPercent", t("alertError"))}
        />
        <SelectField
          label={t("cardBase")}
          options={[
            { value: "commitments", label: t("baseCommitments") },
            { value: "consumption", label: t("baseConsumption") },
          ]}
          value={values.cardBase}
          onChange={(cardBase) =>
            set({ cardBase: cardBase as Budget["cardBase"] })
          }
        />
      </FieldGroup>
      {budget && (
        <FieldGroup>
          <ActionRow
            last
            title={t("archive")}
            icon={{ ios: "archivebox", android: "archive" }}
            pending={archiving.pending}
            onPress={async () => {
              if (
                await archiving.send(`${url}/${budget.id}`, "PATCH", {
                  action: "archive",
                  version: budget.version,
                  archived: true,
                })
              )
                router.back();
            }}
          />
        </FieldGroup>
      )}
    </Sheet>
  );
}

/** What it usually costs, and how the limit being typed compares with the last months. */
function Usual({
  average,
  over,
  onUse,
}: {
  average: string | null;
  over: number | null;
  onUse: (amount: string) => void;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const money = useMoney();
  if (!average)
    return (
      <Text
        size="small"
        tone="muted-foreground"
        style={{ paddingHorizontal: spacing[4] }}
      >
        {t("noSpending")}
      </Text>
    );
  return (
    <Card style={{ paddingVertical: spacing[3], gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text size="small" tone="muted-foreground">
            {p("usualSpending")}
          </Text>
          <Money size="heading" weight="semibold" value={average} />
        </View>
        <SmallButton
          title={p.markup("useAmount", { amount: () => money(average) })}
          onPress={() => onUse(average)}
        />
      </View>
      {over !== null && (
        <Text
          size="small"
          tone="muted-foreground"
          accessibilityLiveRegion="polite"
        >
          {t("limitOver", { count: over })}
        </Text>
      )}
    </Card>
  );
}
